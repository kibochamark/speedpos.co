import { useDispatch, useSelector, type TypedUseSelectorHook } from "react-redux"
import type { RootState, AppDispatch } from "./store"

// Typed wrappers - use these instead of the plain react-redux hooks
// everywhere in the app, so every selector/dispatch is typed against
// RootState/AppDispatch without repeating the generic at each call site.
export const useAppDispatch: () => AppDispatch = useDispatch
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector
