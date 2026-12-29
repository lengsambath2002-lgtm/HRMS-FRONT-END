import { route } from '@/lib/server/route';
import {
  deleteFileOfCompany,
  filenameParam,
  serveFile
} from '@/lib/server/core/file-upload-controller';

/** FileUploadController: GET /files/{filename} (public, SecurityConfiguration permitAll), DELETE (signed in). */
export const GET = route.public(async (_req, { params }) =>
  serveFile(filenameParam(params.filename))
);

export const DELETE = route(async (_req, { user, params }) =>
  deleteFileOfCompany(filenameParam(params.filename), user)
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
