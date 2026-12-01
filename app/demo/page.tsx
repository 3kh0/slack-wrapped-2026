import type { Metadata } from "next";
import { DemoClient } from "./DemoClient";

export const metadata: Metadata = { title: "Example | Slack Wrapped" };

export default function DemoPage() {
  return <DemoClient />;
}
