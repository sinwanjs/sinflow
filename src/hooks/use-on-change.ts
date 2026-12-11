import { onDispose } from "sinwan/component";
import type { ViewportListener } from "../store/flow-store";
import type { Edge } from "../types/edges";
import type { OnSelectionChangeFunc } from "../types/interaction";
import type { Node } from "../types/nodes";
import { useStoreApi } from "./context";

/** Calls `onChange` with the selected nodes and edges whenever the selection of the nearest flow changes, until the component unmounts. */
export function useOnSelectionChange<N extends Node = Node, E extends Edge = Edge>(options: {
  onChange: OnSelectionChangeFunc<N, E>;
}): void {
  const store = useStoreApi<N, E>();
  onDispose(store.addSelectionListener((selection) => options.onChange(selection)));
}

/** Calls `onStart`, `onChange` and `onEnd` as the user pans or zooms the nearest flow, until the component unmounts. */
export function useOnViewportChange(options: ViewportListener): void {
  const store = useStoreApi();
  onDispose(
    store.addViewportListener({
      onStart: (event, viewport) => options.onStart?.(event, viewport),
      onChange: (event, viewport) => options.onChange?.(event, viewport),
      onEnd: (event, viewport) => options.onEnd?.(event, viewport),
    }),
  );
}
