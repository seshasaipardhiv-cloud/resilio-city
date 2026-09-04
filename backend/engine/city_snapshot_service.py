"""
City Snapshot Service — Compatibility Layer
Delegates all operations to the new robust CityDataService with 8 lifecycle states,
topology indexing, and immutable city snapshots.
"""
from typing import Dict, Any, Optional, List
from engine.city_data_service import CityDataService, CityLifecycleState

class CitySnapshotService:
    @classmethod
    def get_storage_directory(cls) -> str:
        return CityDataService.get_storage_directory()

    @classmethod
    def get_snapshot_file_path(cls, city_id: str) -> str:
        return CityDataService.get_snapshot_file_path(city_id)

    @classmethod
    def is_city_ready(cls, city_id: str) -> bool:
        return CityDataService.is_city_ready(city_id)

    @classmethod
    def get_city_status(cls, city_id: str) -> str:
        return CityDataService.get_lifecycle_state(city_id).value

    @classmethod
    def get_snapshot(cls, city_id: str) -> Optional[Dict[str, Any]]:
        return CityDataService.get_snapshot(city_id)

    @classmethod
    def save_snapshot(cls, snapshot: Dict[str, Any]) -> None:
        CityDataService.save_snapshot(snapshot)

    @classmethod
    def build_and_persist_snapshot(cls, city_id: str, city_name_hint: Optional[str] = None) -> Dict[str, Any]:
        return CityDataService.prepare_city(city_id, city_name_hint)

    @classmethod
    def preload_city_in_background(cls, city_id: str, city_name_hint: Optional[str] = None) -> None:
        CityDataService.preload_city_in_background(city_id, city_name_hint)

    @classmethod
    def warm_primary_cities(cls) -> None:
        CityDataService.start_background_preload(["techno_hyderabad"])
