MediPath — Hospital Test Route Optimizer
The fastest route through a hospital — not just the shortest one.
A patient gets a slip with four or five tests — blood test, X-ray, ECG, urine test — but nobody tells them in which order to do them. So they walk back and forth between departments, stand in the wrong queues first, and waste hours inside the hospital.
MediPath fixes that. Pick the tests on the slip, and the A* search algorithm works out the best order to visit each department and the indoor route to follow — minimising total time = walking time + queue waiting time, not just distance.
Built as a working, runnable simulation for an AI exhibition (December 2026).

The Problem
A hospital visit for tests is not one task — it's 4–5 stops in a big, unfamiliar building.
The slip lists the tests, but gives no order and no route.
The shortest route is not the fastest: a nearby department with a 40-minute queue can cost more time than a farther one with no queue.
Queues also change over time — the best order in the morning may not be the best order during rush hour.
The Solution
MediPath treats every department as a node on a hospital grid map and every test order as a route to be evaluated:
Select the tests from the patient's slip.
For every possible order, A* finds the walking path between departments.
The cost of each stop adds the queue wait at that department at the time the patient would actually arrive there.
The order with the lowest total time wins — and the patient simply follows the route on the map.
If the queues change, MediPath re-plans live and can return a completely different order.

How A* Works Here
A* is a best-first search. It always expands the most promising next step first, scored by:
f(n) = g(n) + h(n)
Term
Meaning in MediPath
g(n)
Time already spent — walking so far + queues already waited in
h(n)
Estimated time left — the heuristic
f(n)
Total estimated time if this route is taken
Heuristic: Manhattan distance on the hospital grid — the shortest possible walk ignoring walls and queues. It never overestimates the true cost, so A* is guaranteed to return the optimal route.
Cost function (the key idea):
cost of a stop = walking time to reach it + queue wait on arrival
Queue waits are not fixed numbers — each department's wait changes with the patient's arrival time, so the same route can cost differently depending on when each stop is reached.
Why not Dijkstra?
Dijkstra explores in every direction equally because it has no sense of where the goal is. A* uses the heuristic to aim at the goal, so it explores far fewer nodes and finds the same optimal answer faster. The simulation shows this comparison side by side — nodes explored by A* vs Dijkstra for the same route.

Features
Interactive hospital map — a grid layout with 10 departments and a main entrance as the starting point.
Select your tests — tick the tests on the patient's slip and run the optimiser.
Find My Best Route — A* returns the best visiting order, draws the route on the map, animates the patient walking it, and lists each stop with its arrival time and queue wait.
Time saved — compares the optimised route against simply following the slip order.
A* vs Dijkstra comparison — nodes explored by each algorithm, shown in the results.
Simulate Rush Hour — queue waits spike across departments; re-running re-plans the route and the best order changes.
Live queue board — current wait time for every department, including whether it is rising or falling.

Departments in the Simulation
Department
Room
Blood Test
Blood Lab
Urine Test
Sample Collection
X-Ray
X-Ray Room
MRI Scan
MRI Suite
CT Scan
CT Suite
ECG
ECG Room
Doctor (OPD)
OPD Cabin 4
Ultrasound
Ultrasound
Billing
Billing Counter
Pharmacy
Pharmacy
Every route starts at the Main Entrance.

How to Run
MediPath is a self-contained web simulation — no build step and no internet connection needed at run time.
Clone this repository:
   git clone <repository-url>
   cd medipath
Open the project in a browser — either open index.html directly, or serve the folder locally:
   python3 -m http.server 8000
   # then open http://localhost:8000 in your browser
Run the demo:
Select 4–5 tests.
Click Find My Best Route and watch the patient walk the optimised route.
Click Simulate Rush Hour, then run it again — notice the order change and the Re-planned! result.

Demo Flow (60 seconds)
Problem — "A patient gets a slip with 4–5 tests, but nobody tells them the order."
Optimise — select the tests, click Find My Best Route; point out the best order, arrival times, time saved vs the slip order, and A* vs Dijkstra nodes explored.
Re-plan — click Simulate Rush Hour and run again; the queues spike and the best order changes.
Explain — finish with f(n) = g(n) + h(n): time already spent, plus estimated time left.

Tech Stack
A* search algorithm with a Manhattan-distance heuristic
HTML, CSS and JavaScript — a single interactive web simulation, runs offline in the browser
Grid-based hospital map with per-department live queue modelling

What Makes It Different
Fastest, not shortest — Google Maps gives the shortest route; MediPath gives the fastest one, because it counts queue waiting time.
Time-aware — a department's wait is calculated at the patient's arrival time, not as a fixed number.
Re-plans live — when conditions change, the route changes with them.
A real daily-life problem — not a textbook maze demo; this is a situation every hospital patient has actually faced.

Future Improvements
Real hospital floor plans instead of a sample grid
Live queue data from hospital token / queue-management systems
Multi-floor routing with lifts and stairs
Patient profiles (elderly / wheelchair) that adjust walking speed and route choice
Mobile view for patients to follow the route on their phone

Author
Ansh Rai — B.Tech, Computer Science & Engineering (Data Science)
Portfolio: https://anshr0612.github.io/myportfolio-project/
LinkedIn: https://www.linkedin.com/in/ansh-rai-67a941366
Email: anshr0612@gmail.com

License
This project was built for educational and exhibition purposes. Feel free to explore the code and learn from it.
