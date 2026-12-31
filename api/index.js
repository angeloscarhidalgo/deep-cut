// Vercel entry point for /api/*. Pages and assets come straight from public/ (see vercel.json).
import { connect } from '../server/postgres.js';
import { createHandler } from '../server/index.js';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing.');
export default createHandler(connect(process.env.DATABASE_URL), {
  adminToken: process.env.ADMIN_TOKEN, secureCookies: true, perMinute: 600, /* a campus can share one address */ salt: process.env.DATABASE_URL,
  address: req => req.headers['x-real-ip'] || req.socket.remoteAddress, // set by Vercel, not by the visitor
});
