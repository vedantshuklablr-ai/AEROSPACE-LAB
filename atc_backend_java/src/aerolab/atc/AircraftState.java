package aerolab.atc;

public final class AircraftState {
    public enum Service { NEEDS_CHECK, IN_SERVICE, CLEARED }
    public enum Clearance { HOLD, CLEARED_FOR_TAKEOFF, LANDING, MRO_SERVICE }
    public final String id;
    public Service service = Service.NEEDS_CHECK;
    public Clearance clearance = Clearance.MRO_SERVICE;
    public Integer bay;
    public AircraftState(String id) {
        if (id == null || id.isBlank()) throw new IllegalArgumentException("id required");
        this.id = id;
    }
}
