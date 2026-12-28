import app from "@rarebird/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = (request: Request) => app.fetch(request);
export const POST = (request: Request) => app.fetch(request);
