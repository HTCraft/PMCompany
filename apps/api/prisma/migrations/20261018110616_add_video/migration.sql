-- CreateEnum
CREATE TYPE "VideoRoomStatus" AS ENUM ('SCHEDULED', 'ACTIVE', 'ENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VideoParticipantRole" AS ENUM ('HOST', 'CO_HOST', 'PARTICIPANT', 'VIEWER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'VIDEO_INVITE';
ALTER TYPE "NotificationType" ADD VALUE 'VIDEO_CALL_STARTED';

-- CreateTable
CREATE TABLE "video_rooms" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "description" TEXT,
    "status" "VideoRoomStatus" NOT NULL DEFAULT 'SCHEDULED',
    "creator_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "max_participants" INTEGER NOT NULL DEFAULT 10,
    "is_recording" BOOLEAN NOT NULL DEFAULT false,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "video_participants" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "VideoParticipantRole" NOT NULL DEFAULT 'PARTICIPANT',
    "joined_at" TIMESTAMP(3),
    "left_at" TIMESTAMP(3),
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "video_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "video_transcripts" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'ru',
    "model" TEXT NOT NULL DEFAULT 'nova-3',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "video_transcripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "video_transcript_segments" (
    "id" UUID NOT NULL,
    "transcript_id" UUID NOT NULL,
    "speaker_id" UUID,
    "speaker_label" INTEGER,
    "content" TEXT NOT NULL,
    "start_ms" INTEGER NOT NULL,
    "end_ms" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION,
    "is_final" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "video_transcript_segments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "video_rooms_name_key" ON "video_rooms"("name");

-- CreateIndex
CREATE INDEX "video_rooms_creator_id_idx" ON "video_rooms"("creator_id");

-- CreateIndex
CREATE INDEX "video_rooms_status_idx" ON "video_rooms"("status");

-- CreateIndex
CREATE INDEX "video_rooms_scheduled_at_idx" ON "video_rooms"("scheduled_at");

-- CreateIndex
CREATE INDEX "video_participants_room_id_idx" ON "video_participants"("room_id");

-- CreateIndex
CREATE INDEX "video_participants_user_id_idx" ON "video_participants"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "video_participants_room_id_user_id_key" ON "video_participants"("room_id", "user_id");

-- CreateIndex
CREATE INDEX "video_transcripts_room_id_idx" ON "video_transcripts"("room_id");

-- CreateIndex
CREATE INDEX "video_transcripts_started_at_idx" ON "video_transcripts"("started_at");

-- CreateIndex
CREATE INDEX "video_transcript_segments_transcript_id_start_ms_idx" ON "video_transcript_segments"("transcript_id", "start_ms");

-- CreateIndex
CREATE INDEX "video_transcript_segments_speaker_id_idx" ON "video_transcript_segments"("speaker_id");

-- AddForeignKey
ALTER TABLE "video_rooms" ADD CONSTRAINT "video_rooms_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_participants" ADD CONSTRAINT "video_participants_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "video_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_participants" ADD CONSTRAINT "video_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_transcripts" ADD CONSTRAINT "video_transcripts_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "video_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_transcript_segments" ADD CONSTRAINT "video_transcript_segments_speaker_id_fkey" FOREIGN KEY ("speaker_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_transcript_segments" ADD CONSTRAINT "video_transcript_segments_transcript_id_fkey" FOREIGN KEY ("transcript_id") REFERENCES "video_transcripts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
