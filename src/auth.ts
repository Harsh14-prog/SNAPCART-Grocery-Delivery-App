import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";

import connectdb from "./lib/db";
import userModel from "./models/user.model";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    /* =======================
       CREDENTIALS PROVIDER
    ======================== */
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials) {
        try {
          await connectdb();

          if (!credentials?.email || !credentials?.password) {
            return null;
          }

          // ✅ Explicitly cast to string (IMPORTANT)
          const email = String(credentials.email);
          const password = String(credentials.password);

          const userDoc = await userModel.findOne({ email });

          if (!userDoc || !userDoc.password) {
            return null;
          }

          const isMatch = await bcrypt.compare(
            password, // ✅ string
            userDoc.password, // ✅ string
          );

          if (!isMatch) {
            return null;
          }

          return {
            id: userDoc._id.toString(),
            name: userDoc.name,
            email: userDoc.email,
            role: userDoc.role,
            image: userDoc.image ?? null,
          };
        } catch (error) {
          console.error("Authorize error:", error);
          return null;
        }
      },
    }),

    /* =======================
       GOOGLE PROVIDER
    ======================== */
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],

  /* =======================
       CALLBACKS
  ======================== */
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        await connectdb();

        let dbUser = await userModel.findOne({ email: user.email });

        if (!dbUser) {
          dbUser = await userModel.create({
            name: user.name,
            email: user.email,
            image: user.image,
          });
        } else if (!dbUser.image && user.image) {
          dbUser.image = user.image;
          await dbUser.save();
        }

        user.id = dbUser._id.toString();
        user.role = dbUser.role;
        user.image = dbUser.image;
      }

      return true;
    },

    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.role = user.role;
        token.image = user.image;
      }

      if (trigger === "update" && session?.role) {
        token.role = session.role;
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.name = token.name as string;
        session.user.email = token.email as string;
        session.user.role = token.role as string;
        session.user.image = token.image as string;
      }
      return session;
    },
  },

  /* =======================
       PAGES
  ======================== */
  pages: {
    signIn: "/login",
    error: "/login",
  },

  /* =======================
       SESSION CONFIG
  ======================== */
  session: {
    strategy: "jwt",
    maxAge: 10 * 24 * 60 * 60, // seconds (10 days)
  },

  secret: process.env.AUTH_SECRET,
});
