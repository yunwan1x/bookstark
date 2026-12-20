# Parking-speed contacts

Normal manual driving (garage and outdoor parking, including assessed drives)
runs the contact solver. The reference demonstration and path forecast continue
to terminate at **first touch**; that is a teaching marker, not a speed controller.
The assessment records the time, vehicle part and obstacle of the first contact,
even if the car subsequently travels along the obstruction. Contact never changes
the selected gear, releases a held pedal/steering control, or applies auto-hold.

* In free space, use the existing rear-axle bicycle model, pedal response and
  Ackermann steering, unchanged. The first continuous sweep follows that exact
  arc and checks the existing height-aware body outlines, mirror boxes and wheel
  sections (including wall/kerb heights and parked neighbours).
* At touch, transfer the actual centre velocity and yaw rate to a horizontal
  rigid body. Solve the non-penetrating normal impulse with zero restitution and
  Coulomb friction at the contact point; an off-centre load changes yaw. A flat
  centred frontal contact can naturally have zero speed. A grazing blow normally
  retains tangential speed. A stationary wall, post or parked neighbour is a
  fixed collider; the vehicle cannot accumulate hidden launch speed while pushing.
* Continue sweeping the post-impact rigid motion, including possible secondary
  contacts, with substeps no longer than 1/120 s. Ground tyre forces, steering
  and the live pedals recover rolling motion as the vehicle clears the contact.
  Rotate the centre velocity to the time of each impact before resolving it.
  During slip, each wheel spins according to the component of hub velocity
  along its own rolling direction. The display distinguishes a blocked
  chassis from Auto Hold and suspends the free-rolling power estimate.
  No unchecked displacement is committed in a jammed corner. The service brake
  and normal stopped-vehicle gear interlock still work.
* Under sustained pressure at a verified contact, static tyre friction can
  arrest the tiny sideways motion left by a curved bumper. The fastest
  point must enter below 20 mm/s and leave at no more than 3 mm/s and 20%
  of its incoming speed. A stopped body then ignores up to 4 micrometres
  of approach to that contact. Each new frame checks for a separating
  motion, steering input or a moved obstacle before it can reuse a result.
  A glancing contact still slides along the wall.
* Assumptions: representative planar yaw inertia per unit mass (L²+W²)/12,
  contact friction coefficient 0.28, inelastic normal impact, finite lateral
  and yaw tyre recovery (3.4 m/s² and 1.3 rad/s²). These are **simulation
  parameters**, not measured properties of any named vehicle or material.
  No deformation, glass/mirror breakage, moving cones, vertical suspension,
  rebound calibration, or full crash reconstruction is claimed. Highway traffic
  uses a separate dynamics loop; see its own implementation and acceptance.
