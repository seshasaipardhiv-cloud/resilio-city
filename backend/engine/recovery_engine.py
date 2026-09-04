"""
Recovery Recommendation & Logistics Engine
Generates prioritized structural reconstruction workflows, estimates financial budgets (INR),
calculates required manpower & heavy equipment, and identifies emergency detour corridors.
"""
import math
from typing import Dict, Any, List, Set
from engine.graph_algorithms import GraphAnalyticsEngine

class RecoveryRecommendationEngine:
    @classmethod
    def generateRecoveryPlan(
        cls,
        nodes: Dict[str, Any],
        edges: List[Dict[str, Any]],
        affected_edge_ids: List[str]
    ) -> Dict[str, Any]:
        affected_set: Set[str] = set(affected_edge_ids)
        actions: List[Dict[str, Any]] = []
        total_cost = 0
        total_manpower = 0
        max_hours = 0

        # Perform structural network connectivity analysis
        connectivity = GraphAnalyticsEngine.analyzeConnectivity(nodes, edges)
        isolated_count = len(connectivity["isolatedHospitals"])
        frag_ratio = connectivity["fragmentationRatio"]

        if isolated_count == 0 and frag_ratio < 15:
            emergency_status = "FULLY_ACCESSIBLE"
        elif frag_ratio < 50:
            emergency_status = "PARTIALLY_RESTRICTED"
        else:
            emergency_status = "CRITICAL_ISOLATION_DETECTED"

        # Filter damaged road components
        damaged_edges = [
            e for e in edges
            if e.get("id") in affected_set or e.get("damage_state", "none") != "none" or float(e.get("rci", 100)) < 45
        ]
        sorted_damaged = GraphAnalyticsEngine.rankCriticalRoads(damaged_edges)

        for index, edge in enumerate(sorted_damaged):
            damage_state = edge.get("damage_state", "none")
            is_bridge = bool(
                edge.get("is_bridge") or
                edge.get("type") in ("bridge_deck", "flyover") or
                damage_state == "collapsed"
            )
            length_m = float(edge.get("length", edge.get("length_meters", 100)))

            if is_bridge:
                phase = "Full Reconstruction"
                cost_inr = round(18500000 + (length_m * 15000))
                manpower = 120
                hours = 240  # 10 days
                equipment = ["JCB Backhoe Loaders", "Dump Trucks", "Hydraulic Telescopic Cranes", "Prestressed Concrete Rigs", "Piledrivers"]
            elif damage_state in ("flooded", "subsided"):
                phase = "Structural Stabilization"
                cost_inr = round(4500000 + (length_m * 4500))
                manpower = 60
                hours = 72  # 3 days
                equipment = ["JCB Backhoe Loaders", "Dump Trucks", "High-Capacity Industrial Pumps", "Subgrade Compaction Rollers", "Asphalt Pavers"]
            else:
                phase = "Emergency Clearance"
                cost_inr = round(850000 + (length_m * 1800))
                manpower = 25
                hours = 18
                equipment = ["JCB Backhoe Loaders", "Dump Trucks"]

            detour_route = (
                ["Via Inner Ring Expressway Bypass", "Connect -> Arterial Municipal Grid"]
                if index < 5
                else ["Via Outer Peripheral Bypass (Parallel Corridor)"]
            )

            total_cost += cost_inr
            total_manpower += manpower
            if hours > max_hours:
                max_hours = hours

            if len(actions) < 50:
                actions.append({
                    "phase": phase,
                    "target_edge_id": edge.get("id"),
                    "road_name": edge.get("road_name") or edge.get("name") or "Urban Corridor Segment",
                    "priority_score": max(1, 100 - int(index * 1.5)),
                    "estimated_cost_inr": cost_inr,
                    "manpower_required": manpower,
                    "equipment_needed": equipment,
                    "detour_route": detour_route,
                    "expected_recovery_hours": hours
                })

        return {
            "summary": {
                "total_estimated_cost_inr": total_cost,
                "total_manpower": total_manpower,
                "estimated_completion_days": max(1, math.ceil(max_hours / 24)),
                "emergency_accessibility_status": emergency_status
            },
            "action_items": actions,
            "isolated_emergency_facilities": connectivity["isolatedHospitals"]
        }
