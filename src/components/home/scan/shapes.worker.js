import { buffersOf, builders } from "./shapes";

let all = null;

self.onmessage = ({ data }) => {
  all ||= builders(data);
  const shape = all[data.id]();
  self.postMessage(shape, buffersOf(shape));
};
