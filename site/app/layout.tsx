import type { Metadata } from "next";
import Script from "next/script";
import { Provider } from "@/components/provider";
import { fontVariables } from "@/lib/fonts";
import { appName, basePath } from "@/lib/shared";
import "./global.css";

const origin = process.env.DOCS_ORIGIN ?? "http://localhost:3565";

export const metadata: Metadata = {
  metadataBase: new URL(`${origin}${basePath}`),
  title: { default: appName, template: `%s | ${appName}` },
  description: "Open source code that draws handwritten blackboard videos, in English and Arabic.",
};

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <Provider>{children}</Provider>
        <Script src={`${basePath}/visits.js`} />
      </body>
    </html>
  );
}
