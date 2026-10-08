-- CreateTable
CREATE TABLE "organization_unit_types" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "description" TEXT,
    "default_level" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_unit_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_member_roles" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "description" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_member_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_units" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "description" TEXT,
    "parent_id" UUID,
    "level" INTEGER NOT NULL DEFAULT 0,
    "company_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_organization_units" (
    "user_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_organization_units_pkey" PRIMARY KEY ("user_id","unit_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organization_unit_types_name_key" ON "organization_unit_types"("name");

-- CreateIndex
CREATE INDEX "organization_unit_types_position_idx" ON "organization_unit_types"("position");

-- CreateIndex
CREATE UNIQUE INDEX "organization_member_roles_name_key" ON "organization_member_roles"("name");

-- CreateIndex
CREATE INDEX "organization_member_roles_position_idx" ON "organization_member_roles"("position");

-- CreateIndex
CREATE INDEX "organization_units_parent_id_idx" ON "organization_units"("parent_id");

-- CreateIndex
CREATE INDEX "organization_units_company_id_idx" ON "organization_units"("company_id");

-- CreateIndex
CREATE INDEX "organization_units_level_idx" ON "organization_units"("level");

-- CreateIndex
CREATE INDEX "organization_units_type_id_idx" ON "organization_units"("type_id");

-- CreateIndex
CREATE INDEX "organization_units_is_active_idx" ON "organization_units"("is_active");

-- CreateIndex
CREATE INDEX "user_organization_units_user_id_idx" ON "user_organization_units"("user_id");

-- CreateIndex
CREATE INDEX "user_organization_units_unit_id_idx" ON "user_organization_units"("unit_id");

-- CreateIndex
CREATE INDEX "user_organization_units_role_id_idx" ON "user_organization_units"("role_id");

-- AddForeignKey
ALTER TABLE "organization_units" ADD CONSTRAINT "organization_units_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "organization_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_units" ADD CONSTRAINT "organization_units_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "organization_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_units" ADD CONSTRAINT "organization_units_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "organization_unit_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_organization_units" ADD CONSTRAINT "user_organization_units_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "organization_member_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_organization_units" ADD CONSTRAINT "user_organization_units_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_organization_units" ADD CONSTRAINT "user_organization_units_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "organization_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
