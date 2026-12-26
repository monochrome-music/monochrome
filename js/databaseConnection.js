/**
 * Stores an open connection on its owner and forgets it when the browser closes it. Another tab that upgrades or
 * deletes the database does this, and the next operation then opens a new connection instead of using a stale one.
 *
 * @param {{ db: IDBDatabase|null }} owner
 * @param {IDBDatabase} connection
 */
export function adoptConnection(owner, connection) {
    owner.db = connection;
    connection.onversionchange = () => {
        connection.close();
        owner.db = null;
    };
    connection.onclose = () => {
        owner.db = null;
    };
}
