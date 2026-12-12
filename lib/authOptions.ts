// NextAuth settings. Kept out of app/api/auth/[...nextauth]/route.ts: a route file may only export
// request handlers (GET, POST, ...), and app/layout.tsx needs these too.
import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        userId: { label: 'User ID', type: 'text' },
        password: { label: 'Password', type: 'password' },
        useInttId: { label: 'Use Intt ID', type: 'text' }
      },
      async authorize(credentials) {
        try {
          // Our own backend (API_URL = http(s)://host/api)
          const apiUrl = `${process.env.API_URL}/v1/auth/credentials`;
          const res = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(credentials)
          });

          if (!res.ok) throw new Error('Authentication failed');

          const data = await res.json();
          return data.payload
            ? { id: data.payload.userId, ...data.payload }
            : null;
        } catch (error) {
          console.error('Authorization error:', error);
          return null;
        }
      }
    })
  ],
  session: { strategy: 'jwt' },
  callbacks: {
    jwt: ({ token, user }) => ({ ...token, ...user }),
    session: ({ session, token }) => ({ ...session, user: token })
  },
  pages: { signIn: '/signin' },
  secret: process.env.NEXTAUTH_SECRET,
  debug: process.env.NODE_ENV === 'development'
};
