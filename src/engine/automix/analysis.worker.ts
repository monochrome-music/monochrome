import { createAnalysisHost, type AnalysisRequest } from './analysis-host';

const scope = self as unknown as {
    postMessage(message: unknown, transfer?: Transferable[]): void;
    onmessage: ((event: MessageEvent<AnalysisRequest>) => void) | null;
};

const handle = createAnalysisHost((reply, transfer) => scope.postMessage(reply, transfer ?? []));

scope.onmessage = (event) => void handle(event.data);
