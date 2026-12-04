import { brandIcon } from "../../../lib/brand-icon";

// PNG icons for the web app manifest (Android home screen and splash).
const SIZES = ["192", "512"];

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => SIZES.map((size) => ({ size }));

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size } = await params;
  return brandIcon(Number(size));
}
