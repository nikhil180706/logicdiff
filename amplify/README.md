# LogicDiff — AWS Amplify Gen 3 Backend

This directory holds the AWS Amplify Gen 3 deployment artifacts:

- `schema.sql` — Managed PostgreSQL schema for PostgREST (`workspaces`, `circuits`, `custom_ics`, `sketch_uploads`).
- **Auth:** Better Auth (optional sign-in for cloud saves & live share links; zero-login guest workbench stays open).
- **Storage:** Amazon S3 bucket for uploaded whiteboard/textbook logic sketches (`sketch_uploads.s3_key`).
- **AI:** Amazon Bedrock server-side API routes (`/api/agent`, `/api/vision-import`) with strict Zod validation and deterministic local fallbacks when AWS credentials are not attached.

## Environment Variables
Copy `.env.example` to `.env.local` for local AWS testing, or configure via Amplify Console Environment Variables before running `aws amplifygen3 deploy`.
