package aerolab.atc;
import java.util.HashMap;
import java.util.Map;

public final class CrewDispatchService {
    private final Map<String, Double> remaining = new HashMap<>();
    public void dispatch(String aircraft, double seconds) {
        if (aircraft == null || aircraft.isBlank()) throw new IllegalArgumentException("aircraft id required");
        if (!(Double.isFinite(seconds) && seconds > 0)) throw new IllegalArgumentException("positive finite duration required");
        remaining.put(aircraft, seconds);
    }
    public boolean tick(String aircraft, double dt) {
        if (!(Double.isFinite(dt) && dt >= 0)) throw new IllegalArgumentException("finite non-negative step required");
        Double time = remaining.get(aircraft);
        if (time == null) return false;
        double next = time - dt;
        if (next <= 0) { remaining.remove(aircraft); return true; }
        remaining.put(aircraft, next);
        return false;
    }
    public void cancel(String aircraft) { remaining.remove(aircraft); }
}

