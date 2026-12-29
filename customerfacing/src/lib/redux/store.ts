import { configureStore } from "@reduxjs/toolkit"
import appReducer from "./slices/app-slice"

// Every feature's client state goes here as a slice (see the project's
// "never deviate from Redux" rule), never as component-local state for
// anything beyond private, single-widget UI mechanics (e.g. a table's own
// sort/filter/pagination state). `app` is a placeholder until the first
// real feature slice lands - add a sibling key per slice from there.
export const store = configureStore({
  reducer: { app: appReducer },
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
