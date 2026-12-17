import cors from 'cors';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { v2 as cloudinary } from 'cloudinary';
import { fileURLToPath } from 'url';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOAD_DIR = path.resolve(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Initialize Firebase Admin ONLY for ID token verification (zero IAM required)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });
const adminAuth = getAuth(adminApp);

// Optional Cloudinary configuration
const hasCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET,
);

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = [
  process.env.APP_URL,
  'http://localhost:3000',
  'http://127.0.0.1:3000',
].filter(Boolean) as string[];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.run.app')) {
        callback(null, true);
      } else {
        callback(null, true);
      }
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: '2mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 150,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again shortly.' },
});

app.use('/api', apiLimiter);

// Serve uploaded media files securely
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    next();
  },
  express.static(UPLOAD_DIR),
);

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

// Multer configuration with strict MIME and size limits
const ALLOWED_IMAGE_TYPES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

const ALLOWED_VIDEO_TYPES = new Map<string, string>([
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
  ['video/quicktime', '.mov'],
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.has(file.mimetype) || ALLOWED_VIDEO_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported media format. Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM, MOV.'));
    }
  },
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    mediaStorage: hasCloudinary ? 'cloudinary' : 'local',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  res.json({
    uid: user.uid,
    email: user.email ?? null,
    name: user.name ?? null,
    picture: user.picture ?? null,
    emailVerified: Boolean(user.email_verified),
  });
});

app.post('/api/upload', requireAuth, (req: AuthRequest, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr instanceof Error ? uploadErr.message : 'Upload failed' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No media file provided.' });
      return;
    }

    const isImage = ALLOWED_IMAGE_TYPES.has(file.mimetype);
    const isVideo = ALLOWED_VIDEO_TYPES.has(file.mimetype);
    const mediaType = isVideo ? 'video' : 'image';

    if (isImage && file.size > 12 * 1024 * 1024) {
      res.status(400).json({ error: 'Images must be 12MB or smaller.' });
      return;
    }

    try {
      if (hasCloudinary) {
        const result = await new Promise<{ secure_url: string; bytes: number }>((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            {
              folder: 'socialsphere',
              resource_type: isVideo ? 'video' : 'image',
            },
            (error, uploaded) => {
              if (error || !uploaded) {
                reject(error ?? new Error('Cloudinary upload failed'));
              } else {
                resolve({ secure_url: uploaded.secure_url, bytes: uploaded.bytes });
              }
            },
          );
          stream.end(file.buffer);
        });

        res.json({
          url: result.secure_url,
          mediaType,
          size: result.bytes,
          provider: 'cloudinary',
        });
        return;
      }

      const ext = ALLOWED_IMAGE_TYPES.get(file.mimetype) ?? ALLOWED_VIDEO_TYPES.get(file.mimetype) ?? '.bin';
      const safeName = `${crypto.randomUUID()}${ext}`;
      const targetPath = path.resolve(UPLOAD_DIR, safeName);

      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination.' });
        return;
      }

      await fs.promises.writeFile(targetPath, file.buffer);
      res.json({
        url: `/uploads/${safeName}`,
        mediaType,
        size: file.size,
        provider: 'local',
      });
    } catch (err) {
      console.error('Media storage error:', err);
      res.status(500).json({ error: 'Failed to store uploaded media.' });
    }
  });
});

const httpServer = http.createServer(app);

// Socket.IO real-time messaging & presence server
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: true,
    credentials: true,
  },
  path: '/socket.io',
});

const onlineSockets = new Map<string, Set<string>>();

const getOnlineUids = (): string[] => Array.from(onlineSockets.keys());

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || !token.trim()) {
    next(new Error('Unauthorized'));
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    socket.data.uid = decoded.uid;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  const uid = socket.data.uid as string;
  if (!uid) {
    socket.disconnect();
    return;
  }

  let userSockets = onlineSockets.get(uid);
  const wasOffline = !userSockets || userSockets.size === 0;
  if (!userSockets) {
    userSockets = new Set();
    onlineSockets.set(uid, userSockets);
  }
  userSockets.add(socket.id);

  socket.join(`user:${uid}`);
  socket.emit('presence:list', getOnlineUids());

  if (wasOffline) {
    socket.broadcast.emit('presence:update', { uid, online: true });
  }

  socket.on('typing:start', (payload: { conversationId?: string; recipientUid?: string }) => {
    if (!payload?.recipientUid || !payload?.conversationId) return;
    io.to(`user:${payload.recipientUid}`).emit('typing:update', {
      conversationId: payload.conversationId,
      uid,
      isTyping: true,
    });
  });

  socket.on('typing:stop', (payload: { conversationId?: string; recipientUid?: string }) => {
    if (!payload?.recipientUid || !payload?.conversationId) return;
    io.to(`user:${payload.recipientUid}`).emit('typing:update', {
      conversationId: payload.conversationId,
      uid,
      isTyping: false,
    });
  });

  socket.on('message:send', (payload: { conversationId?: string; recipientUid?: string; messageId?: string; content?: string }) => {
    if (!payload?.recipientUid || !payload?.conversationId || !payload?.content) return;
    io.to(`user:${payload.recipientUid}`).emit('message:new', {
      conversationId: payload.conversationId,
      messageId: payload.messageId ?? '',
      senderUid: uid,
      content: payload.content,
      sentAt: Date.now(),
    });
  });

  socket.on('message:read', (payload: { conversationId?: string; senderUid?: string }) => {
    if (!payload?.senderUid || !payload?.conversationId) return;
    io.to(`user:${payload.senderUid}`).emit('message:read_receipt', {
      conversationId: payload.conversationId,
      readerUid: uid,
    });
  });

  socket.on('notification:ping', (payload: { recipientUid?: string; type?: string }) => {
    if (!payload?.recipientUid || payload.recipientUid === uid) return;
    io.to(`user:${payload.recipientUid}`).emit('notification:new', {
      actorUid: uid,
      type: payload.type ?? 'activity',
    });
  });

  socket.on('disconnect', () => {
    const sockets = onlineSockets.get(uid);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineSockets.delete(uid);
        socket.broadcast.emit('presence:update', { uid, online: false });
      }
    }
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SocialSphere 2.0 server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
