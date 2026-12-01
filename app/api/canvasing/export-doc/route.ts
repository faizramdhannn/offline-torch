import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { buildCanvasingDoc } from "@/components/canvasing/exportDocBuilder";

async function handlePOST(request: NextRequest) {
  try {
    const { data, storeName } = await request.json();

    const buffer = await buildCanvasingDoc(data, storeName);

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="Canvasing_${storeName}_${Date.now()}.docx"`,
      },
    });
  } catch (error) {
    console.error("Error generating document:", error);
    return NextResponse.json(
      {
        error: "Failed to generate document",
        details:
          error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

export const POST = timed("POST /api/canvasing/export-doc", handlePOST);
