package aerolab.atc;
import java.util.*;
import static aerolab.atc.AircraftState.Clearance.*;

/** Deterministic, single-runway educational scheduler. */
public final class ATCScheduler {
    private final Map<String, AircraftState> fleet = new LinkedHashMap<>();
    private final ArrayDeque<String> queue = new ArrayDeque<>();
    private final CrewDispatchService crews = new CrewDispatchService();
    private String runwayOwner;
    public void register(AircraftState a) {
        if (fleet.putIfAbsent(a.id, a) != null) throw new IllegalArgumentException("duplicate id");
    }
    public int assignBay(String id) {
        AircraftState a = require(id);
        if (a.bay != null) return a.bay;
        for (int bay = 1; bay <= 3; bay++) {
            final int candidate = bay;
            if (fleet.values().stream().noneMatch(v -> Objects.equals(v.bay, candidate))) {
                a.bay = bay; return bay;
            }
        }
        return -1;
    }
    public void service(String id) {
        AircraftState a = require(id);
        if (a.bay == null) throw new IllegalStateException("bay required");
        a.service = AircraftState.Service.IN_SERVICE;
        a.clearance = MRO_SERVICE;
        queue.remove(id); crews.dispatch(id, 15);
    }
    public void tick(double dt) {
        for (AircraftState a : fleet.values()) {
            if (a.service == AircraftState.Service.IN_SERVICE && crews.tick(a.id, dt)) {
                a.service = AircraftState.Service.CLEARED;
                a.clearance = HOLD;
            }
        }
    }
    public void requestTakeoff(String id) {
        AircraftState a = require(id);
        if (a.service != AircraftState.Service.CLEARED) throw new IllegalStateException("service required");
        if (!queue.contains(id)) queue.add(id);
        a.clearance = HOLD;
    }
    public String clearNext() {
        if (runwayOwner != null || queue.isEmpty()) return null;
        runwayOwner = queue.remove();
        require(runwayOwner).clearance = CLEARED_FOR_TAKEOFF;
        return runwayOwner;
    }
    public boolean requestLanding(String id) {
        AircraftState a = require(id);
        if (runwayOwner != null && !runwayOwner.equals(id)) { a.clearance = HOLD; return false; }
        runwayOwner = id; a.clearance = LANDING; return true;
    }
    public void releaseRunway(String id) {
        if (Objects.equals(runwayOwner, id)) { runwayOwner = null; require(id).clearance = HOLD; }
    }
    public boolean occupied() { return runwayOwner != null; }
    public List<String> queue() { return List.copyOf(queue); }
    private AircraftState require(String id) {
        AircraftState a = fleet.get(id);
        if (a == null) throw new IllegalArgumentException("unknown aircraft: " + id);
        return a;
    }
    public static void main(String[] args) {
        ATCScheduler s = new ATCScheduler();
        AircraftState a = new AircraftState("Aero-01");
        s.register(a); s.assignBay(a.id); s.service(a.id); s.tick(15);
        s.requestTakeoff(a.id); System.out.println("Cleared: " + s.clearNext());
        System.out.println("Runway occupied: " + s.occupied());
    }
}
