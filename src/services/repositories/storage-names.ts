import type { MobileFlavor } from '@/config/mobile-flavor'
import { query, runStatementSet } from '@/storage/database'

const INSERT_CHUNK = 400

function tableFor(flavor: MobileFlavor): string {
  return flavor === 'temporary' ? 'storage_name_temporary' : 'storage_name_inventory'
}

function uniqueNames(names: string[] | null | undefined): string[] {
  const seen = new Set<string>()
  const rows = Array.isArray(names) ? names : []
  for (const raw of rows) {
    if (typeof raw !== 'string') continue
    const name = raw.trim()
    if (!name || seen.has(name)) continue
    seen.add(name)
  }
  return [...seen]
}

/** Replace only the table for this flavor. The other flavor's names stay untouched. */
export async function replaceStorageNames(
  flavor: MobileFlavor,
  names: string[] | null | undefined,
): Promise<void> {
  const table = tableFor(flavor)
  const next = uniqueNames(names)
  const statements: { sql: string; params?: string[] }[] = [{ sql: `DELETE FROM ${table}` }]
  for (let index = 0; index < next.length; index += INSERT_CHUNK) {
    const chunk = next.slice(index, index + INSERT_CHUNK)
    statements.push({
      sql: `INSERT INTO ${table} (name) VALUES ${chunk.map(() => '(?)').join(', ')}`,
      params: chunk,
    })
  }
  await runStatementSet(statements)
}

export async function listStorageNames(flavor: MobileFlavor): Promise<string[]> {
  const table = tableFor(flavor)
  const rows = await query<{ name: string | null }>(`SELECT name FROM ${table}`)
  return rows.map((row) => row.name?.trim() || '').filter(Boolean)
}
