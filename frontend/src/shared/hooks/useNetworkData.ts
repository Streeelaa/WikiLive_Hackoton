import { useCallback } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import {
  networkNodesAtom,
  networkEdgesAtom,
  networkLoadingAtom,
  networkErrorAtom,
  loadNetworkAtom,
  loadNeighborsAtom,
} from '../atoms/networkAtoms';
import type { NetworkNode, NetworkEdge } from '../types/models';

interface UseNetworkDataReturn {
  networkData: { nodes: NetworkNode[]; edges: NetworkEdge[] };
  loading: boolean;
  error: string | null;
  fetchFullNetwork: () => Promise<void>;
  fetchNeighborhood: (nodeId: string, depth?: number) => Promise<void>;
}

export default function useNetworkData(): UseNetworkDataReturn {
  const nodes = useAtomValue(networkNodesAtom);
  const edges = useAtomValue(networkEdgesAtom);
  const loading = useAtomValue(networkLoadingAtom);
  const error = useAtomValue(networkErrorAtom);
  const loadNetwork = useSetAtom(loadNetworkAtom);
  const loadNeighbors = useSetAtom(loadNeighborsAtom);

  const fetchFullNetwork = useCallback(async () => {
    await loadNetwork();
  }, [loadNetwork]);

  const fetchNeighborhood = useCallback(
    async (nodeId: string, depth = 2) => {
      await loadNeighbors(nodeId, depth);
    },
    [loadNeighbors]
  );

  return {
    networkData: { nodes, edges },
    loading,
    error,
    fetchFullNetwork,
    fetchNeighborhood,
  };
}
