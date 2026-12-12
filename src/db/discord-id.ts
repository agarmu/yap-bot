import { customType } from "drizzle-orm/sqlite-core";

const MAX_DISCORD_ID = (1n << 63n) - 1n;

function encodeDiscordId(id: string): bigint {
    const value = BigInt(id.trim());
    if (value > MAX_DISCORD_ID) {
        throw new RangeError("Discord ID exceeds the signed 64-bit range");
    }
    return value;
}

function decodeDiscordId(value: bigint): string {
    if (typeof value !== "bigint") {
        throw new TypeError(
            "Discord IDs require bun:sqlite safeIntegers: true",
        );
    }
    if (value < 0n || value > MAX_DISCORD_ID) {
        throw new RangeError(
            "Discord ID must be in the nonnegative signed 64-bit range",
        );
    }
    return value.toString();
}

// IDs stay strings in the application and fit in a nonnegative SQLite INTEGER.
export const discordId = customType<{ data: string; driverData: bigint }>({
    dataType: () => "integer",
    toDriver: encodeDiscordId,
    fromDriver: decodeDiscordId,
});
