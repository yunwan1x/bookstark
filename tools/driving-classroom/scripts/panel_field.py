"""Sample a mesh in local metres and estimate smooth tangent planes."""
import numpy as np
import scipy.ndimage as nd


def surface(scene,name,pixel,width,height,origin,order=(2,0,1),minimum=.59,cutoff=.14):
    mat, key = scene.graph[name]
    tris = scene.geometry[key].copy().apply_transform(mat).triangles[:, :, list(order)].copy()
    # Only faces visible from this direction are candidates. Reject near-vertical
    # returns to keep the natural edge between the arch and the shoulder.
    ab, ac = tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    normal = np.cross(ab, ac)
    ny = normal[:, 2] / np.maximum(1e-10, np.linalg.norm(normal, axis=1))
    tris = tris[(ny > cutoff) & (tris[:, :, 2].max(1) > minimum)]
    tris[:, :, :2] = (tris[:, :, :2] - origin) / pixel - .5
    points = np.zeros((height, width), np.float64)
    for tri in tris:
        lo = np.maximum([0, 0], np.ceil(tri[:, :2].min(0)).astype(int))
        hi = np.minimum([width-1, height-1], np.floor(tri[:, :2].max(0)).astype(int))
        if np.any(hi < lo):
            continue
        a, b, c = tri
        u, v = b-a, c-a
        det = u[0]*v[1] - u[1]*v[0]
        if det < 1.e-6:
            continue
        row, col = slice(lo[1], hi[1]+1), slice(lo[0], hi[0]+1)
        x, z = np.ogrid[row, col]
        r = ((z-a[0])*v[1] - (x-a[1])*v[0])/det
        s = ((x-a[1])*u[0] - (z-a[0])*u[1])/det
        y = a[2] + r*u[2] + s*v[2]
        region = points[row, col]
        np.maximum(region, y, out=region, where=(r >= 0) & (s >= 0) & (r+s <= 1))
    return points


def plane(y, weight, radius, pixel):
    """Weighted local tangent planes. Recover the centred least squares
    moments with Gaussian derivatives. The intercept is free, even at
    holes or one-sided boundaries such as a glass seal.
    """
    sd = radius/pixel

    def moment(a, i, j):
        return nd.gaussian_filter(a, sd, order=(i, j), mode='constant', truncate=3.8) * sd**(i+j)

    m = np.maximum(moment(weight, 0, 0), .00001)
    x, z = moment(weight, 1, 0)/m, moment(weight, 0, 1)/m
    xx = moment(weight, 2, 0)/m + 1 - x*x
    zz = moment(weight, 0, 2)/m + 1 - z*z
    xz = moment(weight, 1, 1)/m - x*z
    wy = weight*y
    mean = moment(wy, 0, 0)/m
    xy = moment(wy, 1, 0)/m - x*mean
    zy = moment(wy, 0, 1)/m - z*mean
    div = np.maximum(xx*zz-xz*xz, .0001)
    dx = (zz*xy-xz*zy)/div
    dz = (xx*zy-xz*xy)/div
    return mean-x*dx-z*dz, dx/radius, dz/radius


def normals(levels, mask, radius, crease, pixel):
    raw = np.where(mask, levels, 0.)
    preliminary, _, _ = plane(raw, mask*1., radius, pixel)
    # A robotically straight fillet would erase the swage lines. Keep
    # a narrower tangent fit only where a clear crease is present.
    residual = raw-preliminary
    confidence = mask / (1 + np.square(residual/.008))
    wide, dx, dz = plane(raw, confidence, radius, pixel)
    if crease:
        detail, local_x, local_z = plane(raw, confidence, .013, pixel)
        ridge = nd.gaussian_filter(np.minimum(np.abs(detail-wide), .009)*mask, 2.7)
        detail_weight = np.minimum(.6, np.maximum(0., (ridge-.00065)*175))
        dx += detail_weight*(local_x-dx)
        dz += detail_weight*(local_z-dz)
    norm = np.sqrt(1+dx*dx+dz*dz)
    return np.stack([-dx/norm, -dz/norm, levels], axis=2)
