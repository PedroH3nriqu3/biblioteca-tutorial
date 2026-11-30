import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { ServiceUnavailable } from "../shared/errors";

const endpoint = process.env.RUSTFS_ENDPOINT;
const bucket = process.env.RUSTFS_BUCKET;
const accessKeyId = process.env.RUSTFS_ACCESS_KEY;
const secretAccessKey = process.env.RUSTFS_SECRET_KEY;

const client = endpoint && bucket && accessKeyId && secretAccessKey
  ? new S3Client({
    endpoint,
    region: process.env.RUSTFS_REGION ?? "us-east-1",
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    maxAttempts: 5,
  })
  : null;

let bucketReady: Promise<void> | null = null;

function isMissingBucket(error: unknown): boolean {
  const candidate = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return candidate.name === "NotFound" || candidate.name === "NoSuchBucket" ||
    candidate.$metadata?.httpStatusCode === 404;
}

async function ensureBucket(): Promise<void> {
  if (!client || !bucket) throw new ServiceUnavailable("O armazenamento de fotos não está configurado");
  if (!bucketReady) {
    bucketReady = (async () => {
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
      } catch (error) {
        if (!isMissingBucket(error)) throw error;
        try {
          await client.send(new CreateBucketCommand({ Bucket: bucket }));
        } catch (createError) {
          const name = (createError as { name?: string }).name;
          if (name !== "BucketAlreadyExists" && name !== "BucketAlreadyOwnedByYou") throw createError;
        }
      }
    })();
  }
  try {
    await bucketReady;
  } catch (error) {
    bucketReady = null;
    console.error("RustFS indisponível:", (error as Error).message);
    throw new ServiceUnavailable("O armazenamento de fotos está indisponível no momento");
  }
}

export async function putAuthorPhoto(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await ensureBucket();
  try {
    await client!.send(new PutObjectCommand({
      Bucket: bucket!, Key: key, Body: body, ContentType: contentType,
    }));
  } catch (error) {
    console.error("Falha ao armazenar foto no RustFS:", (error as Error).message);
    throw new ServiceUnavailable("Não foi possível armazenar a foto do autor");
  }
}

export async function getAuthorPhoto(key: string): Promise<{ body: Uint8Array; contentType?: string } | null> {
  await ensureBucket();
  try {
    const object = await client!.send(new GetObjectCommand({ Bucket: bucket!, Key: key }));
    if (!object.Body) throw new Error("RustFS devolveu um objeto sem conteúdo");
    return {
      body: await object.Body.transformToByteArray(),
      contentType: object.ContentType,
    };
  } catch (error) {
    const candidate = error as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (candidate.name === "NoSuchKey" || candidate.$metadata?.httpStatusCode === 404) return null;
    console.error("Falha ao recuperar foto do RustFS:", (error as Error).message);
    throw new ServiceUnavailable("Não foi possível recuperar a foto do autor");
  }
}

export async function deleteAuthorPhoto(key: string): Promise<void> {
  await ensureBucket();
  try {
    await client!.send(new DeleteObjectCommand({ Bucket: bucket!, Key: key }));
  } catch (error) {
    console.error("Falha ao remover foto do RustFS:", (error as Error).message);
    throw new ServiceUnavailable("Não foi possível remover a foto do autor");
  }
}

