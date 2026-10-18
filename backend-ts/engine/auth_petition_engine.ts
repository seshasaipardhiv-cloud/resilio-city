/**
 * Auth & Petition Engine
 * Handles user registration, login, secure administrator authorization, petitions, and notifications.
 */

import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

import crypto from 'crypto';

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PETITIONS_FILE = path.join(DATA_DIR, 'petitions.json');

// ── JWT Secret Management ───────────────────────────────────────────────────
const MIN_SECRET_LENGTH = 32;
const DEPRECATED_STATIC_SECRET = 'resilio_city_jwt_secret_2026_national_digital_twin';

function resolveJwtSecret(): string {
  const configuredSecret = (process.env.JWT_SECRET || process.env.ADMIN_JWT_SECRET || '').trim();

  // Explicitly reject the exposed legacy static secret in production
  if (configuredSecret === DEPRECATED_STATIC_SECRET) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL SECURITY ERROR: Deprecated static JWT_SECRET cannot be used in production. Rotate immediately.');
    }
    console.warn('[Security Warning] Deprecated static JWT secret detected in environment. Generating fresh process secret.');
  } else if (configuredSecret.length >= MIN_SECRET_LENGTH) {
    return configuredSecret;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FATAL SECURITY CONFIGURATION: In production mode, JWT_SECRET (or ADMIN_JWT_SECRET) must be set in environment variables with at least 32 cryptographically secure characters. Refusing to start.'
    );
  }

  // Non-production fallback: generate an ephemeral cryptographically strong secret per process
  const ephemeralSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[Security] No valid JWT_SECRET in environment. Generated ephemeral 256-bit process key. All prior tokens invalidated.');
  return ephemeralSecret;
}

let activeJwtSecret: string = resolveJwtSecret();

/**
 * Invalidate existing sessions and rotate JWT signing secret immediately.
 */
export function rotateJwtSecret(customSecret?: string): string {
  if (customSecret && customSecret.length >= MIN_SECRET_LENGTH) {
    activeJwtSecret = customSecret;
  } else {
    activeJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  console.log('[Security] JWT signing secret rotated. All existing tokens invalidated.');
  return activeJwtSecret;
}

// ── Admin Credentials Management ─────────────────────────────────────────────
export function getAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || 'admin').trim();
}

let runtimeAdminPasswordHash: string | null = null;

function initAdminCredentials(): void {
  // 1. Direct pre-computed bcrypt hash in environment (recommended)
  if (process.env.ADMIN_PASSWORD_HASH && process.env.ADMIN_PASSWORD_HASH.trim().length > 20) {
    runtimeAdminPasswordHash = process.env.ADMIN_PASSWORD_HASH.trim();
    return;
  }

  // 2. Cleartext password in env -> hash immediately with bcrypt work factor 12
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length >= 8) {
    runtimeAdminPasswordHash = bcrypt.hashSync(process.env.ADMIN_PASSWORD.trim(), 12);
    return;
  }

  // 3. In production: do not allow default credentials; fail safely
  if (process.env.NODE_ENV === 'production') {
    runtimeAdminPasswordHash = null;
    console.warn('[Security] Production mode: ADMIN_PASSWORD or ADMIN_PASSWORD_HASH is not configured. Admin login is disabled until credentials are provided.');
    return;
  }

  // 4. In development / testing: generate an ephemeral password if unconfigured
  const ephemeralAdminPass = crypto.randomBytes(16).toString('hex');
  runtimeAdminPasswordHash = bcrypt.hashSync(ephemeralAdminPass, 12);
  console.warn(`[Security] Ephemeral admin credentials initialized for dev/test session. Username: "${getAdminUsername()}"`);
}

initAdminCredentials();

/**
 * Helper for automated testing or runtime admin credential configuration.
 */
export function setAdminCredentialsForTesting(username: string, password: string): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot set in-memory test admin credentials in production mode.');
  }
  process.env.ADMIN_USERNAME = username;
  runtimeAdminPasswordHash = bcrypt.hashSync(password, 12);
}

/**
 * Check whether admin authentication is configured.
 */
export function isAdminAuthConfigured(): boolean {
  return runtimeAdminPasswordHash !== null;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  password_hash: string;
  created_at: string;
}

export type PetitionStatus =
  | 'pending'
  | 'SUBMITTED'
  | 'accepted'
  | 'ACCEPTED'
  | 'provisioning'
  | 'PROVISIONING'
  | 'BOUNDARY_PENDING'
  | 'BOUNDARY_VALIDATING'
  | 'ROADS_PENDING'
  | 'ROADS_VALIDATING'
  | 'READY'
  | 'verified'
  | 'REVIEW_REQUIRED'
  | 'rejected'
  | 'failed'
  | 'FAILED'
  | 'NEEDS_CORRECTION';

export interface Petition {
  id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  city_name: string;
  state: string;
  country: string;
  reason: string;
  status: PetitionStatus;
  canonical_place_id?: string | undefined;
  place_type?: ('CITY' | 'MUNICIPALITY' | 'TOWN' | 'VILLAGE' | 'DISTRICT' | 'LOCALITY') | undefined;
  district?: string | undefined;
  subdistrict_id?: number | undefined;
  subdistrict_name?: string | undefined;
  source_id?: string | undefined;
  source_version?: string | undefined;
  latitude?: number | undefined;
  longitude?: number | undefined;
  geographical_status?: ('VERIFIED' | 'VALIDATED_COORDINATES_ONLY' | 'BOUNDARY_NOT_AVAILABLE' | 'REVIEW_REQUIRED' | 'NEEDS_CORRECTION' | 'REJECTED') | undefined;
  admin_notes?: string | undefined;
  admin_comment?: string | undefined;
  created_at: string;
  resolved_at?: string | undefined;
  city_id?: string | undefined; // generated after acceptance
  provisioning_phase?: string | undefined;
  provisioning_status?: 'IDLE' | 'PROVISIONING' | 'READY' | 'FAILED' | 'REVIEW_REQUIRED' | undefined;
  provisioning_progress?: number | undefined;
  provisioning_logs?: string[] | undefined;
  validation_report?: any | undefined;
  boundary_status?: string | undefined;
  boundary_source?: string | undefined;
  boundary_hash?: string | undefined;
  road_network_status?: string | undefined;
  road_count?: number | undefined;
  inside_count?: number | undefined;
  crossing_count?: number | undefined;
  outside_count?: number | undefined;
  city_readiness?: string | undefined;
  municipality_name?: string | undefined;
}

export type CityPetition = Petition;

// ── User Store ────────────────────────────────────────────────────────────────
function readUsers(): User[] {
  try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')); } catch { return []; }
}
function writeUsers(users: User[]) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
}

// ── Petition Store ────────────────────────────────────────────────────────────
function readPetitions(): Petition[] {
  try { return JSON.parse(fs.readFileSync(PETITIONS_FILE, 'utf-8')); } catch { return []; }
}
function writePetitions(petitions: Petition[]) {
  fs.writeFileSync(PETITIONS_FILE, JSON.stringify(petitions, null, 2), 'utf-8');
}

// ── Email Transporter (using Gmail via env or console fallback) ───────────────
function getTransporter() {
  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
    });
  }
  // Development: log emails to console
  return nodemailer.createTransport({ jsonTransport: true });
}

async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: process.env.EMAIL_USER || 'noreply@resiliocity.in',
      to,
      subject,
      html
    });
    if (!process.env.EMAIL_USER) {
      console.log(`[Email Dev] Would send email to ${to}: Subject="${subject}"`);
      console.log('[Email Dev] Content preview:', html.replace(/<[^>]+>/g, '').substring(0, 200));
    } else {
      console.log(`[Email] Sent to ${to}: ${subject} (${info.messageId})`);
    }
  } catch (err: any) {
    console.warn(`[Email] Failed to send to ${to}: ${err.message}`);
  }
}

function generatePetitionAcceptedEmail(petition: Petition): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><style>
  body { font-family: 'Segoe UI', sans-serif; background: #030610; color: #e0f0ff; margin: 0; padding: 0; }
  .container { max-width: 600px; margin: 0 auto; background: #060c1a; border: 1px solid rgba(0,212,255,0.3); border-radius: 16px; overflow: hidden; }
  .header { background: linear-gradient(135deg, #00d4ff20, #00ff9d10); padding: 32px; text-align: center; border-bottom: 1px solid rgba(0,212,255,0.2); }
  .logo { font-size: 32px; font-weight: 900; background: linear-gradient(90deg, #00d4ff, #00ff9d); -webkit-background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: 2px; }
  .badge { display: inline-block; background: rgba(0,255,157,0.15); border: 1px solid #00ff9d; border-radius: 20px; padding: 6px 18px; font-size: 12px; color: #00ff9d; font-weight: 700; margin-top: 12px; }
  .body { padding: 32px; }
  .city-box { background: rgba(0,212,255,0.08); border: 1px solid rgba(0,212,255,0.3); border-radius: 12px; padding: 20px; margin: 20px 0; }
  .city-name { font-size: 24px; font-weight: 800; color: #00d4ff; margin-bottom: 8px; }
  .detail { font-size: 14px; color: rgba(200,230,255,0.7); margin-bottom: 6px; }
  .footer { padding: 24px 32px; border-top: 1px solid rgba(255,255,255,0.05); font-size: 12px; color: rgba(200,230,255,0.4); text-align: center; }
  .highlight { color: #00ff9d; font-weight: 700; }
</style></head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">🏙️ RESILIO CITY</div>
      <div style="font-size: 13px; color: rgba(0,212,255,0.7); margin-top: 6px; letter-spacing: 1px;">NATIONAL DIGITAL TWIN PLATFORM</div>
      <div class="badge">✅ PETITION ACCEPTED</div>
    </div>
    <div class="body">
      <p>Dear <span class="highlight">${petition.user_name}</span>,</p>
      <p>Great news! Your petition to add <strong>${petition.city_name}</strong> to the Resilio City National Digital Twin Platform has been <span class="highlight">accepted</span> by our administrators.</p>
      <div class="city-box">
        <div class="city-name">🗺️ ${petition.city_name}</div>
        <div class="detail">📍 ${petition.state}, ${petition.country}</div>
        <div class="detail">📋 Your reason: "${petition.reason}"</div>
      </div>
      <p>Our AI engine is now processing the complete road network, municipal boundaries, and infrastructure data for <strong>${petition.city_name}</strong> using OpenStreetMap and satellite data. The city will be visible on the Resilio City dashboard once fully ingested.</p>
      <p>You can now visit the platform and search for <strong>${petition.city_name}</strong> in the city selector.</p>
      <p style="margin-top: 24px; color: rgba(200,230,255,0.6);">Thank you for helping us build a more resilient India, one city at a time.</p>
    </div>
    <div class="footer">
      © 2026 Resilio City · National Urban Digital Twin Platform · ZERO FAKE DATA
    </div>
  </div>
</body>
</html>`;
}

function generatePetitionRejectedEmail(petition: Petition): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><style>
  body { font-family: 'Segoe UI', sans-serif; background: #030610; color: #e0f0ff; margin: 0; padding: 0; }
  .container { max-width: 600px; margin: 0 auto; background: #060c1a; border: 1px solid rgba(255,59,107,0.3); border-radius: 16px; overflow: hidden; }
  .header { background: linear-gradient(135deg, #ff3b6b20, #ff000010); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255,59,107,0.2); }
  .logo { font-size: 32px; font-weight: 900; background: linear-gradient(90deg, #00d4ff, #00ff9d); -webkit-background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: 2px; }
  .badge { display: inline-block; background: rgba(255,59,107,0.15); border: 1px solid #ff3b6b; border-radius: 20px; padding: 6px 18px; font-size: 12px; color: #ff3b6b; font-weight: 700; margin-top: 12px; }
  .body { padding: 32px; }
  .comment-box { background: rgba(255,59,107,0.08); border: 1px solid rgba(255,59,107,0.3); border-radius: 12px; padding: 20px; margin: 20px 0; }
  .footer { padding: 24px 32px; border-top: 1px solid rgba(255,255,255,0.05); font-size: 12px; color: rgba(200,230,255,0.4); text-align: center; }
  .highlight { color: #ff3b6b; font-weight: 700; }
</style></head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">🏙️ RESILIO CITY</div>
      <div style="font-size: 13px; color: rgba(0,212,255,0.7); margin-top: 6px; letter-spacing: 1px;">NATIONAL DIGITAL TWIN PLATFORM</div>
      <div class="badge">❌ PETITION REVIEWED</div>
    </div>
    <div class="body">
      <p>Dear <span style="color:#00d4ff; font-weight:700">${petition.user_name}</span>,</p>
      <p>Thank you for your petition to add <strong>${petition.city_name}</strong>. After careful review, our administrators were unable to approve this request at this time.</p>
      ${petition.admin_comment ? `<div class="comment-box"><strong>Admin Note:</strong><br><em>${petition.admin_comment}</em></div>` : ''}
      <p>You are welcome to re-submit your petition with additional details or at a later time. We are continuously expanding our coverage across India.</p>
      <p style="margin-top: 24px; color: rgba(200,230,255,0.6);">Thank you for your interest in making India more resilient.</p>
    </div>
    <div class="footer">
      © 2026 Resilio City · National Urban Digital Twin Platform
    </div>
  </div>
</body>
</html>`;
}

// ── Auth Functions ────────────────────────────────────────────────────────────
export function registerUser(name: string, email: string, phone: string, password: string): { success: boolean; message: string; token?: string } {
  const users = readUsers();
  if (users.find(u => u.email === email)) {
    return { success: false, message: 'Email already registered' };
  }
  const id = `user_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const password_hash = bcrypt.hashSync(password, 12);
  const user: User = { id, name, email, phone, password_hash, created_at: new Date().toISOString() };
  users.push(user);
  writeUsers(users);
  const token = jwt.sign({ id, email, name, role: 'user' }, activeJwtSecret, { expiresIn: '7d' });
  return { success: true, message: 'Account created successfully', token };
}

export function loginUser(email: string, password: string): { success: boolean; message: string; token?: string; user?: any } {
  const users = readUsers();
  const user = users.find(u => u.email === email);
  if (!user) return { success: false, message: 'No account found with this email' };
  if (!bcrypt.compareSync(password, user.password_hash)) return { success: false, message: 'Incorrect password' };
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name, role: 'user' }, activeJwtSecret, { expiresIn: '7d' });
  return { success: true, message: 'Login successful', token, user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: 'user' } };
}

export function loginAdmin(username: string, password: string): {
  success: boolean;
  message: string;
  token?: string;
  user?: { username: string; role: 'admin' };
} {
  if (!username || !password) {
    return { success: false, message: 'Username and password are required' };
  }

  if (!runtimeAdminPasswordHash) {
    return {
      success: false,
      message: 'Admin authentication is not configured in this environment. Set ADMIN_PASSWORD or ADMIN_PASSWORD_HASH in environment.'
    };
  }

  const expectedUsername = getAdminUsername();
  if (username !== expectedUsername) {
    return { success: false, message: 'Invalid admin credentials' };
  }

  const isValid = bcrypt.compareSync(password, runtimeAdminPasswordHash);
  if (!isValid) {
    return { success: false, message: 'Invalid admin credentials' };
  }

  const token = jwt.sign(
    { id: 'admin', username: expectedUsername, role: 'admin' },
    activeJwtSecret,
    { expiresIn: '8h' }
  );

  return {
    success: true,
    message: 'Admin login successful',
    token,
    user: { username: expectedUsername, role: 'admin' }
  };
}

export function verifyToken(token: string): any {
  if (!token || typeof token !== 'string') return null;
  try {
    return jwt.verify(token, activeJwtSecret);
  } catch {
    return null;
  }
}

export function getTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.substring(7);
}

// ── Petition Functions ────────────────────────────────────────────────────────
export function createPetition(data: {
  user_name: string;
  user_email: string;
  user_phone: string;
  city_name: string;
  state: string;
  country: string;
  reason: string;
  canonical_place_id?: string | undefined;
  place_type?: ('CITY' | 'MUNICIPALITY' | 'TOWN' | 'VILLAGE' | 'DISTRICT' | 'LOCALITY') | undefined;
  district?: string | undefined;
  subdistrict_id?: number | undefined;
  subdistrict_name?: string | undefined;
  source_id?: string | undefined;
  source_version?: string | undefined;
  latitude?: number | undefined;
  longitude?: number | undefined;
  geographical_status?: ('VERIFIED' | 'VALIDATED_COORDINATES_ONLY' | 'BOUNDARY_NOT_AVAILABLE' | 'REVIEW_REQUIRED' | 'NEEDS_CORRECTION' | 'REJECTED') | undefined;
  boundary_source?: string | undefined;
  admin_notes?: string | undefined;
}): Petition {
  const petitions = readPetitions();
  const id = `petition_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const petition: Petition = {
    id,
    ...data,
    status: 'SUBMITTED',
    created_at: new Date().toISOString()
  };
  petitions.push(petition);
  writePetitions(petitions);
  return petition;
}

export function getAllPetitions(): Petition[] {
  return readPetitions();
}

export function getPetitionById(id: string): Petition | undefined {
  return readPetitions().find(p => p.id === id);
}

export function getPetitionStatus(id: string): Petition | undefined {
  return getPetitionById(id);
}

export async function acceptPetition(id: string, adminComment?: string): Promise<{ success: boolean; message: string; city_id?: string }> {
  const petitions = readPetitions();
  const idx = petitions.findIndex(p => p.id === id);
  if (idx === -1) return { success: false, message: 'Petition not found' };
  
  const petition = petitions[idx]!;

  // Prevent double acceptance
  if (petition.status === 'PROVISIONING' || petition.status === 'READY' || petition.status === 'accepted' || petition.status === 'ACCEPTED') {
    return { success: false, message: 'Petition has already been accepted or is currently being provisioned.' };
  }

  // Generate a safe city_id from city_name
  const city_id = petition.city_name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  
  // PART 1: Separate accepted from geographically provisioned
  petition.status = 'PROVISIONING';
  petition.provisioning_phase = 'CITY REQUEST ACCEPTED';
  petition.provisioning_status = 'PROVISIONING';
  petition.provisioning_progress = 10;
  petition.boundary_status = 'ACQUIRING';
  petition.road_network_status = 'PENDING';
  petition.city_readiness = 'PROVISIONING';
  petition.provisioning_logs = [`[${new Date().toISOString()}] Petition accepted by admin. Launching Universal City Provisioning Pipeline...`];
  if (adminComment !== undefined) petition.admin_comment = adminComment;
  petition.resolved_at = new Date().toISOString();
  petition.city_id = city_id;
  petitions[idx] = petition;
  writePetitions(petitions);

  // Send initial acceptance notification email
  await sendEmail(
    petition.user_email,
    `⏳ Your petition for ${petition.city_name} is now being provisioned - Resilio City`,
    generatePetitionAcceptedEmail(petition)
  );

  console.log(`[Admin] Petition ACCEPTED for city: ${petition.city_name} → ID: ${city_id}. Status: PROVISIONING.`);
  return { success: true, message: `Petition accepted. Provisioning pipeline initiated for '${petition.city_name}'.`, city_id };
}

export function updatePetitionProvisioning(
  id: string,
  update: {
    status?: PetitionStatus | undefined;
    provisioning_phase?: string | undefined;
    provisioning_status?: ('IDLE' | 'PROVISIONING' | 'READY' | 'FAILED' | 'REVIEW_REQUIRED') | undefined;
    provisioning_progress?: number | undefined;
    log?: string | undefined;
    report?: any | undefined;
    city_id?: string | undefined;
    boundary_status?: string | undefined;
    boundary_source?: string | undefined;
    boundary_hash?: string | undefined;
    road_network_status?: string | undefined;
    road_count?: number | undefined;
    inside_count?: number | undefined;
    crossing_count?: number | undefined;
    outside_count?: number | undefined;
    city_readiness?: string | undefined;
    municipality_name?: string | undefined;
  }
): void {
  const petitions = readPetitions();
  const idx = petitions.findIndex(p => p.id === id);
  if (idx === -1) return;
  const p = petitions[idx]!;
  if (update.status) p.status = update.status;
  if (update.provisioning_phase) p.provisioning_phase = update.provisioning_phase;
  if (update.provisioning_status) p.provisioning_status = update.provisioning_status;
  if (update.provisioning_progress !== undefined) p.provisioning_progress = update.provisioning_progress;
  if (update.city_id) p.city_id = update.city_id;
  if (update.boundary_status) p.boundary_status = update.boundary_status;
  if (update.boundary_source) p.boundary_source = update.boundary_source;
  if (update.boundary_hash) p.boundary_hash = update.boundary_hash;
  if (update.road_network_status) p.road_network_status = update.road_network_status;
  if (update.road_count !== undefined) p.road_count = update.road_count;
  if (update.inside_count !== undefined) p.inside_count = update.inside_count;
  if (update.crossing_count !== undefined) p.crossing_count = update.crossing_count;
  if (update.outside_count !== undefined) p.outside_count = update.outside_count;
  if (update.city_readiness) p.city_readiness = update.city_readiness;
  if (update.municipality_name) p.municipality_name = update.municipality_name;
  if (update.log) {
    p.provisioning_logs = p.provisioning_logs || [];
    p.provisioning_logs.push(update.log);
  }
  if (update.report) p.validation_report = update.report;
  petitions[idx] = p;
  writePetitions(petitions);
}

export async function rejectPetition(id: string, adminComment?: string): Promise<{ success: boolean; message: string }> {
  const petitions = readPetitions();
  const idx = petitions.findIndex(p => p.id === id);
  if (idx === -1) return { success: false, message: 'Petition not found' };
  
  const petition = petitions[idx]!;
  petition.status = 'rejected';
  if (adminComment !== undefined) petition.admin_comment = adminComment;
  petition.resolved_at = new Date().toISOString();
  petitions[idx] = petition;
  writePetitions(petitions);

  // Send rejection email
  await sendEmail(
    petition.user_email,
    `Update on your petition for ${petition.city_name} - Resilio City`,
    generatePetitionRejectedEmail(petition)
  );

  console.log(`[Admin] Petition REJECTED for city: ${petition.city_name}`);
  return { success: true, message: 'Petition rejected and user notified' };
}

export async function approvePetitionGeography(id: string, adminComment?: string): Promise<{ success: boolean; message: string; petition?: Petition }> {
  const petitions = readPetitions();
  const idx = petitions.findIndex(p => p.id === id);
  if (idx === -1) return { success: false, message: 'Petition not found' };

  const petition = petitions[idx]!;
  petition.geographical_status = 'VERIFIED';
  if (adminComment !== undefined) {
    petition.admin_comment = adminComment;
    petition.admin_notes = adminComment;
  }
  petitions[idx] = petition;
  writePetitions(petitions);

  console.log(`[Admin] Geography APPROVED for petition: ${petition.id} (${petition.city_name}). Status set to VERIFIED.`);
  return { success: true, message: `Geographical review approved for ${petition.city_name}.`, petition };
}

export async function requestPetitionCorrection(id: string, adminComment: string): Promise<{ success: boolean; message: string; petition?: Petition }> {
  const petitions = readPetitions();
  const idx = petitions.findIndex(p => p.id === id);
  if (idx === -1) return { success: false, message: 'Petition not found' };

  const petition = petitions[idx]!;
  petition.geographical_status = 'NEEDS_CORRECTION';
  petition.status = 'NEEDS_CORRECTION';
  petition.admin_comment = adminComment;
  petition.admin_notes = adminComment;
  petitions[idx] = petition;
  writePetitions(petitions);

  // Send notification email to user
  await sendEmail(
    petition.user_email,
    `Action Required: Geographical Correction Needed for ${petition.city_name} - Resilio City`,
    `<p>Dear ${petition.user_name},</p><p>Our administrators reviewed your petition for <strong>${petition.city_name}</strong> and requested a correction:</p><blockquote>${adminComment}</blockquote><p>Please update your petition location details via the Resilio City portal.</p>`
  );

  console.log(`[Admin] Correction REQUESTED for petition: ${petition.id} (${petition.city_name}).`);
  return { success: true, message: `Correction requested for ${petition.city_name}.`, petition };
}
