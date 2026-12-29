import { route } from '@/lib/server/route';
import {
  handleFileUpload,
  serveFile
} from '@/lib/server/core/file-upload-controller';

/** FileUploadController: POST /files/upload (multipart "file" and/or "files"). */
export const POST = route(async (req, { user }) => handleFileUpload(req, user));

/** In Spring, GET /files/upload was GET /files/{filename} with filename "upload" (public). */
export const GET = route.public(async () => serveFile('upload'));

export const maxDuration = 60;

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
