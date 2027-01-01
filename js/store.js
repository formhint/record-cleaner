// The unfinished file, kept in this browser (IndexedDB) so that closing the tab loses nothing. The key isn't kept.
// Where the browser allows no storage, as in some private windows, every call does nothing and `works` is false.

/** @typedef {import("./api.js").Answer} Answer */
/**
 * @typedef {object} Job
 * @property {string} name
 * @property {import("./table.js").ReadOptions} reading
 * @property {import("./records.js").Plan} plan
 * @property {number} next the row to go on from
 * @property {number} records how many the file has
 * @property {number} done how many of them are checked
 * @property {[string, boolean][]} decisions
 */

const NAME = "formhint-record-cleaner";
const JOB = "job";
const FILE = "file";
const ANSWERS = "answers";

/** @type {Promise<IDBDatabase> | undefined} */
let opened;

function open() {
  opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(JOB);
      request.result.createObjectStore(ANSWERS, { autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opened;
}

/**
 * @template T
 * @param {IDBTransactionMode} mode
 * @param {(job: IDBObjectStore, answers: IDBObjectStore) => IDBRequest<T> | void} work
 * @returns {Promise<T | undefined>}
 */
async function transact(mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([JOB, ANSWERS], mode);
    const request = work(transaction.objectStore(JOB), transaction.objectStore(ANSWERS));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const store = {
  works: true,

  /**
   * @template T
   * @param {() => Promise<T>} work
   * @returns {Promise<T | undefined>}
   */
  async try(work) {
    try {
      return await work();
    } catch {
      this.works = false;
      return undefined;
    }
  },

  /** A new file takes the place of the one before. @param {Job} job @param {Uint8Array} bytes the original file */
  begin(job, bytes) {
    return this.try(() =>
      transact("readwrite", (jobs, answers) => {
        answers.clear();
        jobs.put(bytes, FILE);
        jobs.put(job, JOB);
      }),
    );
  },

  /** The answers of a batch and the row after it, both or neither. @param {Job} job @param {Answer[]} batch */
  advance(job, batch) {
    return this.try(() =>
      transact("readwrite", (jobs, answers) => {
        if (batch.length) answers.add(batch);
        jobs.put(job, JOB);
      }),
    );
  },

  /** @param {Job} job */
  save(job) {
    return this.try(() => transact("readwrite", (jobs) => void jobs.put(job, JOB)));
  },

  /** @returns {Promise<Job | undefined>} */
  job() {
    return this.try(() => transact("readonly", (jobs) => jobs.get(JOB)));
  },

  /** @returns {Promise<Uint8Array | undefined>} */
  file() {
    return this.try(() => transact("readonly", (jobs) => jobs.get(FILE)));
  },

  /** @returns {Promise<Answer[]>} */
  async answers() {
    return (await this.try(() => transact("readonly", (_, answers) => answers.getAll())))?.flat() ?? [];
  },

  clear() {
    return this.try(() =>
      transact("readwrite", (jobs, answers) => {
        jobs.clear();
        answers.clear();
      }),
    );
  },
};
