---
kind: phase
name: phase-03-videos
---

# phase-03-videos — Library References

| Biblioteca | Versão alvo | Context7 e referência oficial | APIs em uso |
| --- | --- | --- | --- |
| `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | 3.1194.0 | `/aws/aws-sdk-js-v3` · [presigner](https://github.com/aws/aws-sdk-js-v3/tree/main/packages/s3-request-presigner) · [S3 multipart](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html) | `CreateMultipartUpload`, `UploadPart`, `ListParts`, `CompleteMultipartUpload`, `AbortMultipartUpload`, `HeadObject`, `GetObject`, `PutObject`, `HeadBucket`, `CreateBucket`, `getSignedUrl`, `signableHeaders`, `WHEN_REQUIRED` |
| BullMQ | 6.9.0 | `/taskforcesh/bullmq` · [job IDs](https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/jobs/job-ids.md) · [retries](https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/retrying-failing-jobs.md) | `Queue`, `Worker`, `jobId`, `getJob`, `getState`, `attempts`, `backoff`, `close` |
| ioredis | 5.11.1 | `/redis/ioredis` · [cliente Redis](https://github.com/redis/ioredis) · [conexões BullMQ](https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/connections.md) | Cliente Redis que o BullMQ 6 carrega para opções de conexão em objeto. A série 5 satisfaz os requisitos dos peers BullMQ e TypeORM. |
| Redis | 7.4 Alpine | `/redis/docs` · [AOF](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/) | `appendonly yes`, `maxmemory-policy noeviction` |
| MinIO | RELEASE.2025-10-15T17-29-55Z | `/minio/minio` · [release](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z) · [imagem](https://github.com/coollabsio/minio/pkgs/container/minio/557103840?tag=RELEASE.2025-10-15T17-29-55Z) | S3 path-style, bucket privado, multipart e Range |
| FFmpeg e ffprobe | 5.1, Debian bookworm | `/websites/ffmpeg_documentation` · [ffprobe](https://ffmpeg.org/ffprobe.html) · [FFmpeg](https://ffmpeg.org/ffmpeg.html) · [Debian](https://packages.debian.org/bookworm/ffmpeg) | JSON de streams, `-select_streams`, `-map`, `-frames:v`, `scale`, protocolos e demuxers permitidos |
| TypeORM | 0.3.28, já presente | `/typeorm/typeorm` · [find options](https://typeorm.io/docs/working-with-entity-manager/find-options/) | `transaction`, `pessimistic_write`, update condicional, migrations |

O MCP Context7 retornou a documentação da versão exata do TypeORM e o índice corrente para AWS SDK, BullMQ e FFmpeg. Os manifests npm e o lockfile determinam as versões Node e os testes com os containers confirmam o comportamento das APIs usadas. Manter a série FFmpeg 5.1 do Debian preserva os patches de segurança da distribuição.
