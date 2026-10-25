# Edunova Institute Management System (IMS) - Backend

Production-ready NestJS (v12) backend with PostgreSQL (Neon), Prisma 7, Redis, official `@nestjs/authentication`, `@nestjs/authorization`, and `@nestjs/throttler`.

---

## 1. Architecture Overview

### Authentication System (`@nestjs/authentication`)
- **Access Tokens:** Signed via `TokenService` using HMAC-SHA256 with short configurable lifetimes (`15m`). Verified through `JwtAuthProvider` (extending `JwtBearerProvider`).
- **Refresh Tokens & Rotation:** State persisted through `RedisRefreshTokenStore` implementing the official `RefreshTokenStore` contract. Automatically enforces:
  - Token family tracking.
  - Automatic single-use rotation.
  - Stolen token reuse detection (family revocation).
  - Session revocation (`/auth/logout`, `/auth/logout-all`).
- **Password Security:** Salted and hashed using **Argon2id** (OWASP recommended parameters: 64MB memory, 3 iterations, 4 parallelism).
- **Email Verification & Password Recovery:** Single-use numeric OTPs backed by Redis with server-side HMAC pepper hashing, attempt limits, and resend cooldowns.

### Authorization System (`@nestjs/authorization`)
- **Deny-by-default:** Protected routes declare policy checks using `@Can(PolicyClass, 'ability')` or `@Can.Anyone()`. Unchecked routes are automatically blocked by `AuthorizationGuard`.
- **Policy-Based Access Control:**
  - `StudentPolicy`: Restricts students to their own profiles and academic records.
  - `TeacherPolicy`: Enforces teacher approval requirements (`approvalStatus === 'APPROVED'`) and institute boundaries.
  - `AdminPolicy`: Enforces administrative boundaries within assigned institutes and super-admin privileges.

---

## 2. API Endpoints

### Authentication & Registration
| Method | Endpoint | Access | Rate Limit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register/student` | Public | 5 req / min | Register student (assigns `STUDENT` role, creates profile, sends OTP) |
| `POST` | `/api/auth/register/teacher` | Public | 5 req / min | Register teacher (assigns `TEACHER` role, `PENDING` approval, sends OTP) |
| `POST` | `/api/auth/verify-email` | Public | 5 req / min | Verify email using single-use Redis OTP |
| `POST` | `/api/auth/resend-email-otp` | Public | 3 req / min | Request new OTP (enforces 60s cooldown & anti-enumeration) |
| `POST` | `/api/auth/login` | Public | 5 req / min | Authenticate user, checks active & verified status, issues tokens |
| `POST` | `/api/auth/refresh` | Public | 20 req / min | Rotate refresh token with reuse detection |
| `POST` | `/api/auth/logout` | Authenticated | - | Revoke current session |
| `POST` | `/api/auth/logout-all` | Authenticated | - | Invalidate all sessions across all devices |
| `POST` | `/api/auth/forgot-password` | Public | 3 req / min | Request password reset code (anti-enumeration) |
| `POST` | `/api/auth/reset-password` | Public | 5 req / min | Verify reset OTP, set new password, invalidate all sessions |
| `GET` | `/api/auth/me` | Authenticated | - | Return current authenticated user profile context |
| `GET` | `/api/auth/sessions` | Authenticated | - | View all active sessions |
| `DELETE`| `/api/auth/sessions/:id` | Authenticated | - | Revoke specific session |

### Administration
| Method | Endpoint | Policy Check | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/teachers/pending` | `AdminPolicy.approveTeacher` | List pending teacher registrations in institute |
| `PATCH` | `/api/admin/teachers/:id/approve` | `AdminPolicy.approveTeacher` | Approve teacher account and activate permissions |
| `PATCH` | `/api/admin/teachers/:id/reject` | `AdminPolicy.approveTeacher` | Reject teacher account with reason |
| `PATCH` | `/api/admin/users/:id/status` | `AdminPolicy.manageUsers` | Update account status (`ACTIVE`, `SUSPENDED`, `DEACTIVATED`) |
| `POST` | `/api/admin/bootstrap` | Config-enabled | Initial system administrator bootstrap |

---

## 3. Environment Variables Configuration

Copy `.env.example` to `.env` and configure:

| Variable | Required | Description | Example / Default |
| :--- | :---: | :--- | :--- |
| `PORT` | No | Server listening port | `5000` |
| `NODE_ENV` | No | Environment (`development`, `production`, `test`) | `development` |
| `API_PREFIX` | No | Global HTTP route prefix | `api` |
| `DATABASE_URL` | **Yes** | Neon PostgreSQL connection string | `postgresql://...` |
| `REDIS_URL` | **Yes** | Redis connection URI | `redis://127.0.0.1:6379` |
| `REDIS_KEY_PREFIX` | No | Namespace prefix for Redis keys | `ims:` |
| `AUTH_ACCESS_TOKEN_SECRET` | **Yes** | JWT signing secret (min 32 chars) | Generated with `openssl rand -hex 32` |
| `AUTH_ACCESS_TOKEN_TTL` | No | Access token expiration duration | `15m` |
| `AUTH_REFRESH_TOKEN_TTL` | No | Refresh token expiration duration | `7d` |
| `AUTH_ISSUER` | No | JWT issuer claim | `edunova-backend` |
| `AUTH_AUDIENCE` | No | JWT audience claim | `edunova-frontend` |
| `EMAIL_OTP_PEPPER` | **Yes** | Cryptographic pepper for OTP HMAC | Generated with `openssl rand -hex 32` |
| `EMAIL_OTP_TTL_SECONDS` | No | OTP expiration lifetime | `300` |
| `EMAIL_OTP_RESEND_COOLDOWN_SECONDS` | No | Resend delay between OTP requests | `60` |
| `EMAIL_OTP_MAX_ATTEMPTS` | No | Max invalid OTP attempts before expiry | `5` |
| `EMAIL_OTP_LENGTH` | No | Number of digits in generated OTP | `6` |
| `CORS_ORIGINS` | No | Comma-separated allowed frontend origins | `http://localhost:3000` |
| `THROTTLE_TTL_SECONDS` | No | Rate limit observation window | `60` |
| `THROTTLE_LIMIT` | No | Global requests allowed in window | `100` |

---

## 4. How to Run

### Install Dependencies
```bash
pnpm install
```

### Database Migrations & Seeding
```bash
# Check database migration status
pnpm exec prisma migrate status --config prisma7.config.ts

# Seed default institute (Kishoreganj Polytechnic Institute)
npx tsx prisma/seed.ts
```

### Build & Run
```bash
# Compile TypeScript
pnpm run build

# Start development server with file watching
pnpm run start:dev

# Start production server
pnpm run start:prod
```

### Run Tests & Linter
```bash
# Run unit and integration test suite
pnpm run test

# Run linter
pnpm run lint
```


### Master Catalog & Curriculum Architecture
- **Global Master Catalog:** `Department` and `Subject` models are defined once globally by `SUPER_ADMIN`.
- **Institute Assignment:** Assigned to institutes via the `InstituteDepartment` junction table without duplicate records.
- **Hierarchical Scoping:** Subjects are tied to Departments; Institutes offer Departments; Students and Teachers enroll in Institute-offered Departments.


### Soft Delete & Restore Lifecycle
- **Data Protection:** Business entities (`Institute`, `Department`, `Subject`) utilize non-destructive soft deletes with nullable `deletedAt` timestamps.
- **Enrollment Safety Guard:** Institutes and Departments cannot be deleted if active students or teachers are currently enrolled.
- **Restoration Endpoint:** Archived records can be restored via administrative `POST /api/v1/<entities>/:id/restore` routes.


### Standardized Pagination Envelope
All paginated directory responses strictly place `meta` before `data` in serialized JSON payloads:
```json
{
  "success": true,
  "statusCode": 200,
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 50,
    "totalPages": 3
  },
  "data": [ ... ]
}
```


### Role-Isolated Profile Security
- **Strict Role Isolation:** Student responses exclusively contain `studentProfile` (never `teacherProfile: null`).
- **Academic Session:** Student registration and profile updates standardize on academic `session` (e.g. `"22-23"`).
- **Teacher Approval Workflow:** Teacher profiles require institute administrative approval before receiving elevated capabilities.
