import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { randomBytes, scrypt as cb } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt=promisify(cb);
if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
try {
  await pool.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
  if(process.env.ADMIN_EMAIL || process.env.ADMIN_PASSWORD) {
    const email=(process.env.ADMIN_EMAIL||'').trim().toLowerCase();
    const password=process.env.ADMIN_PASSWORD||'';
    if(!/^\S+@\S+\.\S+$/.test(email)||password.length<12)throw new Error('Admin email and password (min 12 chars) required');
    const salt=randomBytes(16).toString('hex');
    const hash=Buffer.from(await scrypt(password,salt,64)).toString('hex');
    await pool.query('INSERT INTO users(email,name,phone,password_hash,role,email_verified_at) VALUES($1,$2,$3,$4,$5,now()) ON CONFLICT(email) DO NOTHING',[email,'Администратор','',salt+':'+hash,'admin']);
    const {rows:[created]}=await pool.query('SELECT role FROM users WHERE email=$1',[email]);
    if(created?.role!=='admin')throw new Error('Admin email belongs to an existing non-admin account');
  }
  console.log('Database schema ready');
} finally { await pool.end(); }
