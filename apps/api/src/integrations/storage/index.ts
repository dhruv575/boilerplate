import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";

function getClient() {
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

const bucket = () => process.env.R2_BUCKET_NAME!;

export async function upload(
  key: string,
  body: Buffer | Uint8Array | string,
  contentType?: string
): Promise<void> {
  const client = getClient();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
}

export async function download(key: string): Promise<Uint8Array | null> {
  const client = getClient();
  try {
    const res = await client.send(
      new GetObjectCommand({ Bucket: bucket(), Key: key })
    );
    return res.Body ? new Uint8Array(await res.Body.transformToByteArray()) : null;
  } catch {
    return null;
  }
}

export async function remove(key: string): Promise<void> {
  const client = getClient();
  await client.send(
    new DeleteObjectCommand({ Bucket: bucket(), Key: key })
  );
}

export async function list(prefix?: string): Promise<string[]> {
  const client = getClient();
  const res = await client.send(
    new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix })
  );
  return (res.Contents ?? []).map((obj) => obj.Key!);
}
