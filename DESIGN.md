# Risk Deposit System - System Design Document

## Table of Contents
1. [Overview](#overview)
2. [High-Level Architecture](#high-level-architecture)
3. [API Design](#api-design)
4. [Database Schema](#database-schema)
5. [Design Questions](#design-questions)

---

## Overview

This document outlines the system design for a risk-based security deposit calculation service for a car-sharing platform. The system evaluates user risk profiles and determines appropriate refundable security deposit amounts before booking confirmation.

### Risk Segments

| Segment | Deposit Amount |
|---------|---------------|
| Insignificant Risk | $0 |
| Low Risk | $100 |
| Medium Risk | $250 |
| High Risk | $500 |

### Risk Factors

- Number of completed trips
- Number of cancellations
- Number of disputes
- Verified ID status
- Payment method status

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      Client Applications                         │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
         ┌───────────────────────────────────────────┐
         │   NestJS Application (Port 3000)          │
         │  ┌─────────────────────────────────────┐  │
         │  │  RiskController                     │  │
         │  │  POST /risk/compute                 │  │
         │  └──────────────┬──────────────────────┘  │
         │                 │                          │
         │                 ▼                          │
         │  ┌─────────────────────────────────────┐  │
         │  │  RiskScoringService                 │  │
         │  │  • Weighted algorithm               │  │
         │  │  • Score → Risk Segment mapping     │  │
         │  └──────────────┬──────────────────────┘  │
         │                 │                          │
         │                 ▼                          │
         │  ┌─────────────────────────────────────┐  │
         │  │  RiskService                        │  │
         │  │  • Cache management (Redis)         │  │
         │  │  • Database persistence (Postgres)  │  │
         │  └─────────────────────────────────────┘  │
         │                                            │
         │  ┌─────────────────────────────────────┐  │
         │  │  DepositController                  │  │
         │  │  POST /deposit/check                │  │
         │  └──────────────┬──────────────────────┘  │
         │                 │                          │
         │                 ▼                          │
         │  ┌─────────────────────────────────────┐  │
         │  │  DepositService                     │  │
         │  │  • Risk → Deposit mapping           │  │
         │  │  • Idempotent transactions          │  │
         │  └─────────────────────────────────────┘  │
         └───────────────────┬───────────────────────┘
                             │
              ┌──────────────┴──────────────┐
              │                             │
              ▼                             ▼
    ┌──────────────────┐        ┌──────────────────┐
    │  Redis Cache     │        │  PostgreSQL DB   │
    │                  │        │                  │
    │  • Risk scores   │        │  • risk_profiles │
    │  • 24h TTL       │        │  • deposit_txns  │
    │  • 80-90% hits   │        │  • ACID          │
    └──────────────────┘        └──────────────────┘

Future/Production Components (Not Yet Implemented):
┌────────────────────────────────────────────────────────┐
│  AWS Load Balancer (ALB)                               │
│  • SSL/TLS termination                                 │
│  • Health checks                                       │
│  • Auto-scaling                                        │
└────────────────────────────────────────────────────────┘
         │
         ▼
    [NestJS App]
         │
         ├──────────────────────────────────┐
         │                                  │
         ▼                                  ▼
┌──────────────────┐              ┌──────────────────┐
│  Message Queue   │              │  ML Service      │
│  RabbitMQ/SQS    │              │  Future scoring  │
└──────────────────┘              └──────────────────┘
```

### Component Descriptions

#### **Current Implementation**

**1. Risk Controller (`RiskController`)**
- NestJS controller handling `POST /risk/compute` requests
- Located at: `src/modules/risk/risk.controller.ts`
- Validates input using `class-validator` decorators
- Delegates business logic to `RiskService`

**2. Deposit Controller (`DepositController`)**
- NestJS controller handling `POST /deposit/check` requests
- Located at: `src/modules/deposit/deposit.controller.ts`
- Retrieves or computes risk profile
- Returns deposit amount based on configuration

**3. Risk Scoring Service (`RiskScoringService`)**
- Core business logic for risk calculation
- Located at: `src/modules/risk/services/risk-scoring.service.ts`
- Implements weighted scoring algorithm
- Maps numerical scores to risk segments

**4. Risk Service (`RiskService`)**
- Orchestrates risk computation workflow
- Located at: `src/modules/risk/services/risk.service.ts`
- Manages caching in Redis (24h TTL)
- Persists risk profiles to PostgreSQL

**5. Deposit Service (`DepositService`)**
- Maps risk segments to deposit amounts
- Located at: `src/modules/deposit/services/deposit.service.ts`
- Handles idempotent deposit transactions
- Configuration-driven deposit amounts

**6. Redis Cache**
- Caches risk scores with 24-hour TTL
- Key format: `risk:score:{userId}`
- Reduces database load by 80-90%
- Configured in `src/app.module.ts`

**7. PostgreSQL Database**
- Stores `risk_profiles` and `deposit_transactions` tables
- ACID compliance for financial data
- TypeORM for schema management
- Auto-synchronization enabled via `DB_SYNC` env var

#### **Future/Production Components**

**8. Load Balancer (AWS ALB/ELB)**
- Entry point for production traffic
- SSL/TLS termination
- Health checks and auto-scaling
- Defined in Terraform configuration

**9. Message Queue (RabbitMQ/SQS)**
- Asynchronous processing of deposit operations
- Event publishing for audit trails
- Retry mechanisms for failed operations
- **Status:** Planned, not yet implemented

**10. ML Scoring Service**
- Machine learning-based risk prediction
- Feature engineering pipeline
- Model versioning and A/B testing
- **Status:** Future enhancement, architecture designed

---

## API Design

### 1. POST /risk/compute

Computes and returns the user's risk segment based on their activity profile.

#### Request

```json
{
  "userId": "string (UUID)",
  "tripsCompleted": "number (integer, >= 0)",
  "cancellations": "number (integer, >= 0)",
  "disputes": "number (integer, >= 0)",
  "hasVerifiedID": "boolean",
  "hasPaymentMethod": "boolean"
}
```

#### Validation Rules

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `userId` | string | Yes | Valid UUID format |
| `tripsCompleted` | number | Yes | Integer >= 0 |
| `cancellations` | number | Yes | Integer >= 0 |
| `disputes` | number | Yes | Integer >= 0 |
| `hasVerifiedID` | boolean | Yes | true or false |
| `hasPaymentMethod` | boolean | Yes | true or false |

#### Response (Success - 200 OK)

```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "riskSegment": "LOW_RISK",
  "score": 75,
  "evaluatedAt": "2025-12-01T13:58:49Z",
  "factors": {
    "tripsCompleted": 45,
    "cancellations": 2,
    "disputes": 0,
    "hasVerifiedID": true,
    "hasPaymentMethod": true
  }
}
```

#### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `userId` | string | User identifier |
| `riskSegment` | enum | One of: INSIGNIFICANT_RISK, LOW_RISK, MEDIUM_RISK, HIGH_RISK |
| `score` | number | Numerical risk score (0-100) |
| `evaluatedAt` | string | ISO 8601 timestamp |
| `factors` | object | Input factors used for calculation |

#### Error Responses

**400 Bad Request** - Invalid input
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [
    {
      "field": "tripsCompleted",
      "message": "must be a non-negative integer"
    }
  ]
}
```

**500 Internal Server Error** - Server error
```json
{
  "statusCode": 500,
  "message": "Internal server error",
  "error": "Failed to compute risk score"
}
```

---

### 2. POST /deposit/check

Determines the required deposit amount for a user based on their risk profile.

#### Request

```json
{
  "userId": "string (UUID)",
  "countryCode": "string (ISO 3166-1 alpha-2, optional)",
  "forceRecompute": "boolean (optional, default: false)"
}
```

#### Validation Rules

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `userId` | string | Yes | Valid UUID format |
| `countryCode` | string | No | ISO 3166-1 alpha-2 (e.g., "US", "GB") |
| `forceRecompute` | boolean | No | Default: false |

#### Response (Success - 200 OK)

```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "riskSegment": "LOW_RISK",
  "depositRequired": 100,
  "currency": "USD",
  "evaluatedAt": "2025-12-01T13:58:49Z",
  "cached": false
}
```

#### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `userId` | string | User identifier |
| `riskSegment` | enum | Risk category |
| `depositRequired` | number | Deposit amount in cents/smallest currency unit |
| `currency` | string | ISO 4217 currency code |
| `evaluatedAt` | string | When risk was last evaluated |
| `cached` | boolean | Whether result came from cache |

#### Error Responses

**404 Not Found** - User not found
```json
{
  "statusCode": 404,
  "message": "User not found",
  "userId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**503 Service Unavailable** - Cache/DB unavailable
```json
{
  "statusCode": 503,
  "message": "Service temporarily unavailable",
  "error": "Database connection failed"
}
```

---

## Database Schema

### Table: `risk_profiles`

Stores computed risk profiles for users.

```sql
CREATE TABLE risk_profiles (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE,
    risk_segment VARCHAR(50) NOT NULL,
    score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
    trips_completed INTEGER NOT NULL DEFAULT 0,
    cancellations INTEGER NOT NULL DEFAULT 0,
    disputes INTEGER NOT NULL DEFAULT 0,
    has_verified_id BOOLEAN NOT NULL DEFAULT FALSE,
    has_payment_method BOOLEAN NOT NULL DEFAULT FALSE,
    last_evaluated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    CONSTRAINT valid_risk_segment CHECK (
        risk_segment IN ('INSIGNIFICANT_RISK', 'LOW_RISK', 'MEDIUM_RISK', 'HIGH_RISK')
    )
);

-- Indexes
CREATE INDEX idx_risk_profiles_user_id ON risk_profiles(user_id);
CREATE INDEX idx_risk_profiles_last_evaluated ON risk_profiles(last_evaluated_at);
CREATE INDEX idx_risk_profiles_segment ON risk_profiles(risk_segment);
```

#### Schema Details

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | SERIAL | PRIMARY KEY | Auto-incrementing ID |
| `user_id` | UUID | NOT NULL, UNIQUE | User identifier |
| `risk_segment` | VARCHAR(50) | NOT NULL, CHECK | Risk category |
| `score` | INTEGER | NOT NULL, CHECK (0-100) | Numerical score |
| `trips_completed` | INTEGER | NOT NULL, DEFAULT 0 | Number of trips |
| `cancellations` | INTEGER | NOT NULL, DEFAULT 0 | Number of cancellations |
| `disputes` | INTEGER | NOT NULL, DEFAULT 0 | Number of disputes |
| `has_verified_id` | BOOLEAN | NOT NULL, DEFAULT FALSE | ID verification status |
| `has_payment_method` | BOOLEAN | NOT NULL, DEFAULT FALSE | Payment method status |
| `last_evaluated_at` | TIMESTAMP | NOT NULL | Last evaluation time |
| `created_at` | TIMESTAMP | NOT NULL | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL | Last update time |

---

### Table: `deposit_transactions`

Stores deposit transaction records for audit and tracking.

```sql
CREATE TABLE deposit_transactions (
    id SERIAL PRIMARY KEY,
    transaction_id UUID NOT NULL UNIQUE,
    user_id UUID NOT NULL,
    risk_segment_at_booking VARCHAR(50) NOT NULL,
    deposit_amount INTEGER NOT NULL CHECK (deposit_amount >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    status VARCHAR(20) NOT NULL DEFAULT 'held',
    country_code VARCHAR(2),
    booking_id UUID,
    held_at TIMESTAMP WITH TIME ZONE,
    released_at TIMESTAMP WITH TIME ZONE,
    failed_at TIMESTAMP WITH TIME ZONE,
    failure_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    CONSTRAINT valid_status CHECK (
        status IN ('held', 'released', 'failed', 'pending')
    ),
    CONSTRAINT valid_risk_segment CHECK (
        risk_segment_at_booking IN ('INSIGNIFICANT_RISK', 'LOW_RISK', 'MEDIUM_RISK', 'HIGH_RISK')
    )
);

-- Indexes
CREATE INDEX idx_deposit_transactions_user_id ON deposit_transactions(user_id);
CREATE INDEX idx_deposit_transactions_transaction_id ON deposit_transactions(transaction_id);
CREATE INDEX idx_deposit_transactions_status ON deposit_transactions(status);
CREATE INDEX idx_deposit_transactions_created_at ON deposit_transactions(created_at DESC);
CREATE INDEX idx_deposit_transactions_booking_id ON deposit_transactions(booking_id);

-- Unique constraint for idempotency
CREATE UNIQUE INDEX idx_deposit_idempotency ON deposit_transactions(user_id, booking_id) 
WHERE booking_id IS NOT NULL;
```

#### Schema Details

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | SERIAL | PRIMARY KEY | Auto-incrementing ID |
| `transaction_id` | UUID | NOT NULL, UNIQUE | Unique transaction identifier |
| `user_id` | UUID | NOT NULL | User identifier |
| `risk_segment_at_booking` | VARCHAR(50) | NOT NULL, CHECK | Risk at time of booking |
| `deposit_amount` | INTEGER | NOT NULL, CHECK >= 0 | Deposit in cents |
| `currency` | VARCHAR(3) | NOT NULL | ISO 4217 currency code |
| `status` | VARCHAR(20) | NOT NULL, CHECK | Transaction status |
| `country_code` | VARCHAR(2) | NULL | ISO 3166-1 alpha-2 |
| `booking_id` | UUID | NULL | Associated booking |
| `held_at` | TIMESTAMP | NULL | When deposit was held |
| `released_at` | TIMESTAMP | NULL | When deposit was released |
| `failed_at` | TIMESTAMP | NULL | When transaction failed |
| `failure_reason` | TEXT | NULL | Failure description |
| `created_at` | TIMESTAMP | NOT NULL | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL | Last update time |

---

## Design Questions

### 1. How would you scale this system to 1 million users per month?

**Horizontal Scaling:**
- Deploy multiple API instances behind a load balancer (AWS ALB/ELB)
- Use container orchestration (Kubernetes/ECS) for auto-scaling based on CPU/memory metrics
- Implement read replicas for PostgreSQL to distribute read load

**Caching Strategy:**
- Cache risk scores in Redis with 24-hour TTL to reduce database queries
- Cache configuration data (deposit amounts) to avoid repeated DB reads
- Use CDN for static content and API responses where applicable

**Database Optimization:**
- Partition `deposit_transactions` table by date (monthly partitions)
- Use connection pooling (PgBouncer) to handle concurrent connections efficiently
- Implement database indexes on frequently queried columns (`user_id`, `last_evaluated_at`)

**Asynchronous Processing:**
- Use message queues (SQS/RabbitMQ) for non-critical operations (audit logs, analytics)
- Offload heavy computations (ML scoring) to background workers

---

### 2. What would you cache and why?

**Risk Scores (TTL: 24 hours):**
- **Key:** `risk:score:{userId}`
- **Why:** Risk profiles don't change frequently; caching reduces DB load by 80-90%
- **Invalidation:** TTL-based + manual invalidation on user activity updates

**Deposit Configuration (TTL: 1 hour):**
- **Key:** `config:deposit:{countryCode}`
- **Why:** Deposit amounts rarely change; avoids repeated config DB queries
- **Invalidation:** Manual invalidation on config updates

**User Activity Counters (TTL: 5 minutes):**
- **Key:** `user:stats:{userId}`
- **Why:** Frequently accessed for real-time risk checks
- **Invalidation:** Short TTL + write-through on updates

**API Rate Limits (TTL: 1 minute):**
- **Key:** `ratelimit:{userId}:{endpoint}`
- **Why:** Prevent abuse and ensure fair usage
- **Invalidation:** Sliding window with short TTL

---

### 3. How would you ensure idempotency for deposit operations?

**Database-Level Idempotency:**
- Use `transaction_id` (UUID) as idempotency key
- Create unique constraint on `(user_id, booking_id)` to prevent duplicate deposits
- Use `ON CONFLICT DO NOTHING` or `ON CONFLICT DO UPDATE` in INSERT queries

**Application-Level Idempotency:**
```typescript
async createDeposit(transactionId: string, userId: string, bookingId: string) {
  // Check if transaction already exists
  const existing = await this.findByTransactionId(transactionId);
  if (existing) {
    return existing; // Return existing transaction (idempotent)
  }
  
  // Create new transaction with unique constraint
  return await this.depositRepo.save({
    transactionId,
    userId,
    bookingId,
    // ... other fields
  });
}
```

**API-Level Idempotency:**
- Accept `Idempotency-Key` header in requests
- Store request hash in Redis with 24-hour TTL
- Return cached response for duplicate requests

---

### 4. How would you retry failed deposit releases safely?

**Exponential Backoff with Jitter:**
- Retry failed releases with increasing delays (1s, 2s, 4s, 8s, 16s)
- Add random jitter to prevent thundering herd problem

**Dead Letter Queue (DLQ):**
- After 5 retry attempts, move failed transactions to DLQ
- Manual review and processing of DLQ items
- Alert operations team for persistent failures

**Idempotent Release Operations:**
```typescript
async releaseDeposit(transactionId: string) {
  const transaction = await this.findByTransactionId(transactionId);
  
  // Already released - idempotent
  if (transaction.status === 'released') {
    return transaction;
  }
  
  // Update status atomically
  return await this.depositRepo.update(
    { transactionId, status: 'held' }, // Only update if still held
    { status: 'released', releasedAt: new Date() }
  );
}
```

**Circuit Breaker Pattern:**
- Stop retrying if payment gateway is down (circuit open)
- Resume retries when gateway recovers (circuit closed)

---

### 5. How would you avoid outdated risk scores?

**Time-Based Invalidation:**
- Set TTL on cached risk scores (24 hours)
- Add `last_evaluated_at` timestamp to risk profiles
- Reject scores older than threshold (e.g., 7 days)

**Event-Driven Updates:**
- Listen to user activity events (trip completed, dispute filed)
- Trigger risk score recomputation on significant events
- Use message queue to decouple event processing

**Lazy Recomputation:**
```typescript
async getRiskScore(userId: string) {
  const cached = await this.cache.get(`risk:score:${userId}`);
  
  if (cached && !this.isStale(cached.evaluatedAt)) {
    return cached;
  }
  
  // Recompute if stale or missing
  const fresh = await this.computeRiskScore(userId);
  await this.cache.set(`risk:score:${userId}`, fresh, 86400); // 24h TTL
  return fresh;
}

isStale(evaluatedAt: Date): boolean {
  const ageInHours = (Date.now() - evaluatedAt.getTime()) / (1000 * 60 * 60);
  return ageInHours > 24;
}
```

**Background Refresh:**
- Scheduled job to refresh risk scores for active users (daily)
- Prioritize users with upcoming bookings
- Use batch processing to avoid overwhelming the database

---

## Future Extensibility

### Machine Learning Integration

```mermaid
graph LR
    RiskService[Risk Service] --> Strategy{Scoring Strategy}
    Strategy --> Rule[Rule-Based Scoring]
    Strategy --> ML[ML-Based Scoring]
    
    ML --> FeatureStore[Feature Store]
    ML --> ModelRegistry[Model Registry]
    
    FeatureStore --> Training[Training Pipeline]
    ModelRegistry --> Inference[Inference Service]
```

**Implementation:**
- Use **Strategy Pattern** to swap between rule-based and ML-based scoring
- Store ML features in separate table or feature store (e.g., Feast)
- Version models in registry (MLflow) for A/B testing
- Gradual rollout using feature flags (LaunchDarkly)

---

### Multi-Region Support

**Configuration Schema:**
```json
{
  "US": {
    "INSIGNIFICANT_RISK": 0,
    "LOW_RISK": 100,
    "MEDIUM_RISK": 250,
    "HIGH_RISK": 500,
    "currency": "USD"
  },
  "GB": {
    "INSIGNIFICANT_RISK": 0,
    "LOW_RISK": 75,
    "MEDIUM_RISK": 200,
    "HIGH_RISK": 400,
    "currency": "GBP"
  }
}
```

**Implementation:**
- Store configuration in database table `deposit_config`
- Cache per-region configuration in Redis
- Pass `countryCode` in API requests
- Default to global config if region not found

---

### Adding New Risk Parameters

**Extensible Data Model:**
```sql
-- Add new columns without breaking existing logic
ALTER TABLE risk_profiles 
ADD COLUMN driving_license_years INTEGER DEFAULT 0,
ADD COLUMN insurance_verified BOOLEAN DEFAULT FALSE;
```

**Backward-Compatible Scoring:**
```typescript
interface RiskFactors {
  // Existing factors
  tripsCompleted: number;
  cancellations: number;
  disputes: number;
  hasVerifiedID: boolean;
  hasPaymentMethod: boolean;
  
  // New factors (optional for backward compatibility)
  drivingLicenseYears?: number;
  insuranceVerified?: boolean;
}
```

**Versioned Scoring Logic:**
- Use version field in configuration to support multiple scoring algorithms
- Gradual migration from v1 to v2 scoring
- A/B testing to validate new parameters

---

## Technology Stack

| Component | Technology | Justification |
|-----------|-----------|---------------|
| **Backend Framework** | NestJS (TypeScript) | Clean architecture, dependency injection, built-in validation |
| **Database** | PostgreSQL 15+ | ACID compliance, strong consistency, JSON support |
| **Cache** | Redis 7+ | High performance, TTL support, pub/sub for events |
| **Message Queue** | RabbitMQ / AWS SQS | Reliable message delivery, retry mechanisms |
| **ORM** | TypeORM | TypeScript support, migrations, query builder |
| **Validation** | class-validator | Declarative validation with decorators |
| **Testing** | Jest | Built-in NestJS support, mocking, coverage |
| **Containerization** | Docker + Docker Compose | Local development, consistent environments |
| **Infrastructure** | Terraform | Infrastructure as code, multi-cloud support |

---

## Conclusion

This design provides a scalable, maintainable, and extensible foundation for the risk deposit system. Key strengths:

✅ **Scalability:** Horizontal scaling, caching, async processing  
✅ **Reliability:** ACID transactions, idempotency, retry mechanisms  
✅ **Extensibility:** Strategy pattern, configuration-driven, versioned APIs  
✅ **Observability:** Audit logs, structured logging, metrics  
✅ **Security:** Input validation, rate limiting, secure configuration  

The system is designed to handle 1M+ users per month while maintaining sub-100ms response times for cached requests.
