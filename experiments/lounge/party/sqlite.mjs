// The application uses only positional parameters and synchronous statements.
// Workers supplies the transaction boundary and enforces foreign keys itself.
export function durableDatabase(storage) {
  const { sql } = storage
  function row(value) {
    if (value) for (const key of Object.keys(value)) {
      if (value[key] instanceof ArrayBuffer) value[key] = new Uint8Array(value[key])
    }
    return value
  }
  return {
    sql,
    exec: statement => sql.exec(statement),
    transactionSync: fn => storage.transactionSync(fn),
    prepare(statement) {
      const execute = (...args) => sql.exec(statement, ...args)
      return {
        get: (...args) => row(execute(...args).next().value),
        all: (...args) => execute(...args).toArray().map(row),
        run: (...args) => ({ changes: execute(...args).rowsWritten }),
      }
    },
  }
}
