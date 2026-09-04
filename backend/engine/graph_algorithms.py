"""
Graph Algorithms & Analytics Suite
Production-grade graph structural equations:
Connected Components, Network Fragmentation, Critical Road Ranking, and Shortest Path.
"""
from typing import Dict, Any, List, Set, Optional
import heapq

class GraphAnalyticsEngine:
    @classmethod
    def analyzeConnectivity(cls, nodes: Dict[str, Any], edges: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Computes connected components to detect network fragmentation and isolated emergency hubs (hospitals/airports).
        """
        adj: Dict[str, List[str]] = {n: [] for n in nodes}

        # Construct adjacency list from intact edges
        for e in edges:
            damage_state = e.get("damage_state", "none")
            if damage_state not in ("collapsed", "flooded"):
                src = str(e.get("source", ""))
                tgt = str(e.get("target", ""))
                if src in adj: adj[src].append(tgt)
                if tgt in adj: adj[tgt].append(src)

        visited: Set[str] = set()
        components = 0
        largest_component_size = 0

        for node_id in nodes:
            if node_id not in visited:
                components += 1
                size = 0
                queue = [node_id]
                visited.add(node_id)
                while queue:
                    curr = queue.pop(0)
                    size += 1
                    for neighbor in adj.get(curr, []):
                        if neighbor not in visited:
                            visited.add(neighbor)
                            queue.append(neighbor)
                if size > largest_component_size:
                    largest_component_size = size

        total_nodes = max(1, len(nodes))
        fragmentation_ratio = round((1.0 - largest_component_size / total_nodes) * 100.0, 1)

        # Detect isolated hospitals or emergency rescue installations
        isolated_hospitals: List[str] = []
        for n_id, n in nodes.items():
            if n.get("is_emergency_hub") or n.get("type") in ("hospital", "airport") or n.get("is_hospital"):
                conn = adj.get(n_id, [])
                if len(conn) == 0 or fragmentation_ratio > 40:
                    isolated_hospitals.append(n.get("label") or n.get("name") or n_id)

        return {
            "componentCount": components,
            "isolatedHospitals": isolated_hospitals,
            "fragmentationRatio": fragmentation_ratio
        }

    @classmethod
    def rankCriticalRoads(cls, edges: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Calculates betweenness / bottleneck priority to rank structural critical road segments.
        Higher score = more critical to reconstruct first.
        """
        def score(e: Dict[str, Any]) -> float:
            traffic = float(e.get("average_traffic", e.get("traffic_volume_vph", e.get("traffic_capacity", 1000))))
            rci = max(1.0, float(e.get("rci", 80)))
            fail_prob = float(e.get("failure_probability", 0.05))
            crit = float(e.get("criticality", 1.0))
            return (traffic / rci) * (1.0 + fail_prob) * (1.0 + crit)

        return sorted(edges, key=score, reverse=True)

    @classmethod
    def shortestPath(
        cls,
        source_id: str,
        target_id: str,
        nodes: Dict[str, Any],
        edges: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Dijkstra's Shortest Path algorithm by travel time (seconds).
        """
        adj: Dict[str, List[Tuple[str, float, str]]] = {n: [] for n in nodes}
        for e in edges:
            if e.get("damage_state") != "collapsed":
                src = str(e.get("source", ""))
                tgt = str(e.get("target", ""))
                length = float(e.get("length", e.get("length_meters", 100)))
                speed_kmh = max(10.0, float(e.get("speed_limit", e.get("speed_limit_kmh", 40))))
                time_s = float(e.get("travel_time_seconds", (length / (speed_kmh * 1000 / 3600))))
                e_id = str(e.get("id", ""))
                if src in adj: adj[src].append((tgt, time_s, e_id))
                if tgt in adj: adj[tgt].append((src, time_s, e_id))

        dist: Dict[str, float] = {n: float("inf") for n in nodes}
        prev: Dict[str, Optional[str]] = {n: None for n in nodes}

        if source_id in dist:
            dist[source_id] = 0.0
            pq = [(0.0, source_id)]
            while pq:
                d, curr = heapq.heappop(pq)
                if d > dist[curr]:
                    continue
                if curr == target_id:
                    break
                for neighbor, time_s, _ in adj.get(curr, []):
                    alt = d + time_s
                    if alt < dist[neighbor]:
                        dist[neighbor] = alt
                        prev[neighbor] = curr
                        heapq.heappush(pq, (alt, neighbor))

        path: List[str] = []
        u = target_id
        if prev.get(u) is not None or u == source_id:
            while u is not None:
                path.insert(0, u)
                u = prev.get(u)

        return {
            "path": path,
            "totalTravelTimeSeconds": dist.get(target_id, -1) if dist.get(target_id) != float("inf") else -1
        }
