import { cc } from "sinwan/component";
import { Dynamic, Show } from "sinwan/control-flow";
import { untrack } from "sinwan/reactivity";
import { getBezierPath, getSimpleBezierPath } from "../core/bezier";
import { getSmoothStepPath } from "../core/smooth-step";
import { getStraightPath } from "../core/straight";
import { useStoreApi } from "../hooks/context";
import { ConnectionLineType, type EdgePathResult } from "../types/edges";
import type { ConnectionInProgress } from "../types/interaction";
import { isComponent } from "./resolve";
import type { ConnectionLineComponent, ConnectionLineComponentProps } from "./types";

/** The path of a connection line of `type` between two points and sides. Internal: the default connection line. */
export function connectionPath(props: ConnectionLineComponentProps): EdgePathResult {
  const ends = {
    sourceX: props.fromX,
    sourceY: props.fromY,
    sourcePosition: props.fromPosition,
    targetX: props.toX,
    targetY: props.toY,
    targetPosition: props.toPosition,
  };
  switch (props.connectionLineType) {
    case ConnectionLineType.Straight:
      return getStraightPath(ends);
    case ConnectionLineType.Step:
      return getSmoothStepPath({ ...ends, borderRadius: 0 });
    case ConnectionLineType.SmoothStep:
      return getSmoothStepPath(ends);
    case ConnectionLineType.SimpleBezier:
      return getSimpleBezierPath(ends);
    case ConnectionLineType.Bezier:
      return getBezierPath(ends);
  }
}

/** The line drawn while connecting when no `connectionLineComponent` is given. Internal. */
export const DefaultConnectionLine = cc<ConnectionLineComponentProps>((props) => (
  <path
    d={connectionPath(props)[0]}
    fill="none"
    class={`sinflow__connection-path${props.connectionStatus ? ` ${props.connectionStatus}` : ""}`}
    style={props.style}
  />
));

type ConnectionLineProps = {
  type: ConnectionLineType | undefined;
  component: unknown;
  style: string | undefined;
};

function statusOf(state: ConnectionInProgress): "valid" | "invalid" | null {
  return state.isValid === true ? "valid" : state.isValid === false ? "invalid" : null;
}

const ActiveLine = cc<ConnectionLineProps>((props) => {
  const store = useStoreApi();
  const start = untrack(store.connection);
  if (!start.inProgress) return null;
  let last: ConnectionInProgress = start;
  const state = () => {
    const current = store.connection();
    if (current.inProgress) last = current;
    return last;
  };
  return (
    <g class="sinflow__connection">
      <Dynamic
        component={isComponent<ConnectionLineComponent>(props.component) ? props.component : DefaultConnectionLine}
        fromX={state().from.x}
        fromY={state().from.y}
        toX={state().to.x}
        toY={state().to.y}
        fromPosition={state().fromPosition}
        toPosition={state().toPosition}
        connectionLineType={props.type ?? ConnectionLineType.Bezier}
        connectionStatus={statusOf(state())}
        fromNode={state().fromNode}
        fromHandle={state().fromHandle}
        toNode={state().toNode}
        toHandle={state().toHandle}
        pointer={state().pointer}
        style={props.style}
      />
    </g>
  );
});

/** Draws the connection being made, if any, in the edge layer. Internal: part of the edge renderer. */
export const ConnectionLine = cc<ConnectionLineProps>((props) => {
  const store = useStoreApi();
  return (
    <Show when={store.connection().inProgress}>
      <ActiveLine type={props.type} component={props.component} style={props.style} />
    </Show>
  );
});
