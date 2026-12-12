# What the video shows, checked against the code

The data structures and snippets the diagrams draw, read from the WebGPU code. "Before" is `master` at 0.10.1. "After" is the head of the last pull request of the series, gkjohnson/three-mesh-bvh#1047, which holds the work of #1040 to #1043 and #1046. The narration rounds every number; the figures it rounds are at the end.

## The node before: 64 bytes, two children

| Words (4 bytes each) | Inner node | Leaf |
| --- | --- | --- |
| 0 to 5 | box of the left child: min x y z, max x y z, as floats | unused |
| 6 to 11 | box of the right child | unused |
| 12 | offset to the right child (the left child is the next node) | first triangle |
| 13 | split axis | triangle count |
| 14, 15 | padding | padding |

Every node of the binary tree is one record, leaves included. The stack is 60 node indices. The old loop pops a node, tests both child boxes, and pushes the far child and then the near one, each only if it was hit. For rays "near" is a guess: `ray.direction[ splitAxis ] >= 0.0` means left first.

```wgsl
let hitLeft  = intersectsBounds( ray, node.leftBounds );
let hitRight = intersectsBounds( ray, node.rightBounds );
let leftToRight = ray.direction[ splitAxis ] >= 0.0;
// push the far child, then the near one
```

## The node after: 64 bytes, four children

| Words | Field | Content |
| --- | --- | --- |
| 0 to 2 | `origin` | floats x y z: the minimum corner of the children |
| 3 | `exponents` | a byte per axis: the step on that axis is 2^(e − 127) |
| 4, 5, 6 | `bounds[0..2]` | min x, min y, min z. In each word, child i is byte i |
| 7, 8, 9 | `bounds[3..5]` | max x, max y, max z, packed the same way |
| 10 to 13 | `childLow[0..3]` | the low 32 bits of each child reference |
| 14, 15 | `childHigh[0..1]` | the high 16 bits of each child reference, two to a word |

- A side of a child's box is `origin + q × step`, with q from 0 to 255. The min is rounded down and the max up, so the stored box holds the real one.
- An unused slot has min 255 and max 0 on every axis, so every ray leaves it before it enters.
- A child reference is 48 bits: 2 bits of kind (inner node, triangle leaf, object leaf of the top tree), an index, and data. A triangle leaf holds its first triangle and its count: a leaf has no node of its own.
- A four-wide node with float boxes would need 4 × 24 = 96 bytes for the boxes alone.

## Collapsing two-wide into four-wide

`getCollapse` walks the binary tree bottom-up. For each node and for k = 1 to 4 slots it keeps the cheapest way to give those slots to the node's two subtrees (1 + 3, 2 + 2, 3 + 1 of four). A subtree with one slot becomes a wide node of its own, and costs its surface area plus the cost of its own best four slots. Leaves cost nothing and take one slot. A slot is left empty where that is cheaper. The choice is cached, so a refit packs into the same shape. From Ylitie, Karras and Laine 2017.

## Four boxes against a ray

```wgsl
let rate   = scale * ray.invDirection;                           // scale = the step per axis
let offset = ( node.origin - ray.origin ) * ray.invDirection;
let t0x = vec4f( ( vec4u( near.x ) >> SHIFTS ) & vec4u( 0xffu ) ) * rate.x + offset.x;
let t1x = vec4f( ( vec4u( far.x ) >> SHIFTS ) & vec4u( 0xffu ) ) * rate.x + offset.x;
// the same for y and z
let t0 = max( max( t0x, t0y ), t0z );
let t1 = min( min( t1x, t1y ), t1z );
return select( t0, vec4f( - 1.0 ), t1 < t0 );                    // entry distance of each child, or a miss
```

`SHIFTS` is `vec4u( 0u, 8u, 16u, 24u )`: one word becomes the four bytes of the four children. `near` and `far` are the min and max words, swapped where the ray points the negative way.

## Sorting four children, and the stack

```wgsl
const SKIP = 0xffffffffu;
let keys = select( vec4u( SKIP ),
	( bitcast<vec4u>( dist ) & vec4u( 0xfffffffcu ) ) | vec4u( 0u, 1u, 2u, 3u ),
	dist >= vec4f( 0.0 ) );
let lo = min( keys.xz, keys.yw );
let hi = max( keys.xz, keys.yw );
let mid = vec2u( max( lo.x, lo.y ), min( hi.x, hi.y ) );
let sorted = vec4u( min( lo.x, lo.y ), min( mid.x, mid.y ), max( mid.x, mid.y ), max( hi.x, hi.y ) );
```

- The bits of a positive float order the same way as the float. The low 2 bits of each key are replaced by the slot of the child, and a miss is `0xFFFFFFFF`, which sorts last.
- Five comparators on four wires, in this order: (0,1) and (2,3) together, then (0,2) and (1,3) together, then (1,2).
- The nearest child is entered at once. If more were hit, one word is pushed:

| Bits | 31 to 8 | 7, 6 | 5, 4 | 3, 2 | 1, 0 |
| --- | --- | --- | --- | --- | --- |
| | node index | slot of the fourth | slot of the third | slot of the next nearest | how many wait, less one |

Taking a waiting child reads its node again, takes the slot in bits 3 and 2, and shifts the others down.

## The branch that went

Before, inside the box test, twice per node:

```wgsl
let parallel = ray.direction == vec3f( 0.0 );
if ( any( parallel & ( ( ray.origin < boundsMin ) | ( ray.origin > boundsMax ) ) ) ) {
	return - 1.0;
}
let invDir = 1.0 / select( ray.direction, vec3f( 1.0 ), parallel );
```

After, once per ray and once more for each object it enters:

```wgsl
const MAX_INV = 1e18;
ray.invDirection = clamp( select( 1.0 / select( direction, vec3f( 1.0 ), parallel ),
                                  vec3f( MAX_INV ), parallel ),
                          vec3f( - MAX_INV ), vec3f( MAX_INV ) );
```

With a reciprocal of 1e18 on a parallel axis, the two slab distances are huge. Origin outside the slab: both have the same sign, and the box is missed. Origin inside: opposite signs, and the axis limits nothing.

## Leaves

- The target leaf size went 10, then 4, then 1. At 1 the surface area heuristic alone ends a leaf: a split is taken only when `1 + 1.25 × ( chance of left × count left + chance of right × count right )` is less than `1.25 × count`.
- `inlineTriangles` (an option, off by default) stores a triangle as three `vec4`, 48 bytes, in the order of the leaves:

| vec4 | xyz | w |
| --- | --- | --- |
| 0 | `edge1` = b − a | index of a |
| 1 | `edge2` = c − a | index of b |
| 2 | `a` | index of c |

  It replaces the 12 bytes of three indices, so it costs 36 bytes more per triangle. Before: three indices, then three vertex reads elsewhere.
- The test rejects with one condition, and is source that is pasted into the leaf loops:

```wgsl
let n = cross( edge1, edge2 );
let det = - dot( direction, n );
let invdet = 1.0 / det;
let AO = origin - a;
let DAO = cross( AO, direction );
let u = dot( edge2, DAO ) * invdet;
let v = - dot( edge1, DAO ) * invdet;
let t = dot( AO, n ) * invdet;
if ( abs( det ) >= 1e-15 && u >= 0.0 && v >= 0.0 && u + v <= 1.0 && t >= 0.0 && t < closest ) { … }
```

## What the loop carries

| | During the loop | After the loop, once |
| --- | --- | --- |
| Ray, first hit | distance, u, v, det, triangle, object | normal, side, barycentric coordinates, indices |
| Closest point | distance squared, triangle, object | point, barycentric coordinates, normal, side, indices |

Before, the whole result was written at every closer triangle, and the normal was transformed to world space each time the ray left an object.

## Closest point in object space

Before: each child box was transformed to world space, where a rotated box is a larger one. After: the point is transformed into the space of the object once, and the squared gap to a box is weighted per axis:

```latex
d^2_{\text{world}} \ge m_x\,\Delta x^2 + m_y\,\Delta y^2 + m_z\,\Delta z^2
```

`m` is the diagonal of the Gram matrix of the object's 3 × 3 matrix (the squared lengths of its columns), less the absolute off-diagonal entries of the same row. Without shear those are zero and the bound is exact. Under strong shear all three fall back to one lower bound.

## The numbers behind the round ones

Geometric mean over three scenes (a torus knot and an irregular soup of a million triangles each, and 103 instances of a 32 thousand triangle mesh), in million queries per second on an RTX 3060 Ti. Each step is measured against the one before, with `inlineTriangles` on from #1042.

| Step | All queries | Rays | Closest point |
| --- | --- | --- | --- |
| before | 39 | 68 | 22 |
| #1040 four-wide quantized nodes, nearest first | 44 (+12%) | 82 (+20%) | 23 (+5%) |
| #1041 leaves of 4, values kept per ray, a leaner hit | 57 (+30%) | 112 (+38%) | 29 (+23%) |
| #1042 inline triangles, one-condition test, deferred ray hit | 57 (+1%) | 130 (+16%) | 25 (−12%) |
| #1043 leaves ended by the heuristic | 65 (+12%) | 152 (+17%) | 27 (+8%) |
| #1046 closest point in object space | 70 (+9%) | 152 | 33 (+20%) |
| #1047 closest point result deferred | 75 (+6%) | 152 | 37 (+13%) |
| in all | 1.9× | 2.2× | 1.7× |

The node buffer of the torus knot: 17.9 MB before, 3.4 after #1040, 7.8 with leaves of 4, 15.5 with leaves ended by the heuristic. Building takes about half as long again in all.

The experiments of the graveyard are bhouston/three-mesh-bvh#2 (ordering and pruning on the binary tree), #28 to #31 (pruning on the wide tree), #13 and #32 (eager leaves), #16 to #18 (eight-wide), #11 and #15 (spatial splits), #24, #25, #27 and #33 (closest point leaves) and #34 (reading two words).
