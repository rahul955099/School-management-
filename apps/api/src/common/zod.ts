import { type PipeTransform } from "@nestjs/common";
import { ApiBody } from "@nestjs/swagger";
import { z } from "zod";
import { Errors } from "./errors";

/** Validates and strips a request body/query with a zod schema (strict: unknown keys are rejected). */
export class ZodPipe<T extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}
  transform(value: unknown): z.infer<T> {
    const r = this.schema.safeParse(value ?? {});
    if (r.success) return r.data;
    const fields = r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    throw Errors.validation(fields[0]?.message ?? "Some fields are invalid", { fields });
  }
}

export const zodBody = <T extends z.ZodType>(schema: T) => new ZodPipe(schema);

/** Documents a zod-validated body in Swagger from the same schema. */
export const ApiZodBody = (schema: z.ZodType) => ApiBody({ schema: z.toJSONSchema(schema, { unrepresentable: "any" }) as object });
