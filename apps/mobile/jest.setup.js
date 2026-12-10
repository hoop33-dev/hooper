/* global jest */
// AsyncStorage is a native module — use the package's in-memory mock so
// modules that persist to it (the query cache, the auth profile cache) load
// under Jest.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
