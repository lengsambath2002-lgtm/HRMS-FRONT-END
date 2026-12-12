import NextAuth from 'next-auth';
import { authOptions } from '@/lib/authOptions';

// A route file may only export request handlers; the options live in lib/authOptions.
const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
