import type { NextRequest } from "next/server";
import { serverConfig, slackApps } from "@/lib/config";
import { authorize } from "@/lib/oauth";

export const GET = (req: NextRequest) =>
  authorize(req, crypto.getRandomValues(new Uint32Array(1))[0] % slackApps().length, { team: serverConfig().teamId });
