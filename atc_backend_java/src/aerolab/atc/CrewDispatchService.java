package aerolab.atc;
import java.util.HashMap;
import java.util.Map;

public final class CrewDispatchService {
    private final Map<String, Double> remaining = new HashMap<>();
    public void dispatch(String aircraft, double seconds) {
        if (!(seconds > 0)) throw new IllegalArgumentException("positive duration required");
        remaining.putIfAbsent(aircraft, seconds);
    }
    public boolean tick(String aircraft, double dt) {
        Double time = remaining.get(aircraft);
        if (time == null) return false;
        double next = time - Math.max(0, dt);
        if (next <= 0) { remaining.remove(aircraft); return true; }
        remaining.put(aircraft, next);
        return false;
    }
    public void cancel(String aircraft) { remaining.remove(aircraft); }
}
