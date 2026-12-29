import { createSlice } from "@reduxjs/toolkit"

// Placeholder slice - Redux's own combineReducers rejects a genuinely empty
// reducer map ("Store does not have a valid reducer"), so this exists to
// keep the store valid until the first real feature slice lands. Extend
// this one (or add a sibling slice) rather than deleting it outright.
const appSlice = createSlice({
  name: "app",
  initialState: {},
  reducers: {},
})

export default appSlice.reducer
