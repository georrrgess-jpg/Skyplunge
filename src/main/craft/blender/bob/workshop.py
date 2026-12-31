"""Editable assemblies for objects whose defining parts need to fit together.
The floor is z=0, the front is -Y. Only the public builders enter bob.KIT.
"""
import math
from .materials import make
from .ready import _whole
from .solids import box, capsule, cylinder, lathe, plate, sphere, torus, tube

INK, MILK, TRIM = '#18212c', '#fff2d6', '#e54a32'
STEEL, OAK = 'brushed steel', 'walnut'


def _dial(x, y, z, radius, depth, finish, name):
  return cylinder(radius, depth, (x, y, z), axis='y', mat=finish, name=name)


def photo_camera(size=1, color='#36534f', at=(0, 0, 0), rot=None, on=None):
  """A film rangefinder with a stepped lens, optical finder and winding controls."""
  p = [box((2.7, .84, 1.65), (0, 0, .825), bevel=.14, mat=STEEL, name='Alloy shell'),
       box((2.73, .88, 1.08), (0, 0, .70), bevel=.09, mat=color, name='Leather wrap'),
       box((.44, .21, .95), (-1.03, -.46, .70), bevel=.095, mat=INK, name='Hand grip')]
  for x, w in ((.85, .54), (.21, .32)):
    for y, d, h, c in ((-.43, .10, .32, INK), (-.485, .018, .22, '#537c9a')):
      p.append(box((w, d, h), (x, y, 1.422), bevel=.028, mat=c, name='Viewfinder'))
      w *= .78
  for x in (-.91, .92):
    p += [cylinder(.265, .146, (x, 0, 1.69), mat=INK, name='Winder'),
          cylinder(.236, .056, (x, 0, 1.78), mat=STEEL, name='Dial')]
  p += [cylinder(.118, .11, (-.42, -.12, 1.68), mat=TRIM, name='Shutter'),
        _dial(-.61, -.44, 1.42, .075, .04, TRIM, 'Meter')]
  for y, r, d, c in ((-.50,.63,.2,STEEL),(-.72,.564,.30,INK),(-.9,.535,.09,'brass'),(-1,.54,.17,INK)):
    p.append(_dial(.11, y, .71, r, d, c, 'Lens barrel'))
  for i in range(6):
    p.append(torus(.56, .014, (.11, -.60-.044*i, .71), axis='y', mat='#374151', name='Focus ring'))
  p += [torus(.426, .025, (.11, -1.088, .71), axis='y', mat=STEEL, name='Filter thread'),
        sphere((.39,.084,.39), (.11,-1.07,.71), mat=make('glossy black','#102541',rough=.07), name='Coated lens'),
        sphere((.095,.012,.045), (-.05,-1.144,.878), rot=(0,-32,0), mat='#8adcde', name='Lens reflection')]
  return _whole('Rangefinder', p, at, rot, on, size)


def telescope(size=1, color='#24526a', at=(0, 0, 0), rot=None, on=None):
  """Refractor on a splayed wooden tripod, with a smaller parallel finder."""
  p = [cylinder(.25, .19, (0,0,1.79), mat='brass', name='Tripod head'),
       cylinder(.083,.45,(0,0,2), mat=INK, name='Azimuth spindle'),
       cylinder(.49,.055,(0,0,1.04), mat='brass', name='Spreader')]
  for i in range(3):
    a = i*math.tau/3 - .43
    def leg(r, z):
      return (r*math.cos(a), r*math.sin(a), z)
    p += [capsule(leg(.17,1.78),leg(.99,.08), .086, .05, mat=OAK, name='Tripod leg'),
          capsule(leg(.99,.13),leg(1,.06), .06, mat=INK, name='Foot'),
          capsule(leg(.52,1.09),leg(.55,1.03), .09, mat='brass', name='Leg clamp')]
  def axis(t, up=0):
    return (.8*t-.6*up, 0, 2.33+.6*t+.8*up)
  for start,end,r,c in ((-1.38,-.7,.085,INK),(-1.18,.98,.22,color),(.84,1.36,.27,'brass'),
                        (-1.41,-1.33,.13,'brass'),(-1.22,-1.13,.25,'brass'),(-.14,.14,.249,'brass'),(1.35,1.38,.24,INK)):
    p.append(tube([axis(start),axis(end)], r, curve=False, caps='flat', mat=c, name='Optical tube'))
  p += [_dial(0,-.25,2.33,.137,.115,INK,'Elevation knob'),
        capsule(axis(-.54,.17),axis(-.54,.35),.036,mat='brass',name='Finder mount'),
        tube([axis(-.93,.35),axis(-.22,.35)],.079,curve=False,caps='flat',mat='brass',name='Finder')]
  return _whole('Refractor', p, at, rot, on, size)


def grand_piano(size=1, color='#171b26', at=(0, 0, 0), rot=None, on=None):
  """Baby grand. Independent keys span A0 through C8, in octave groups of two and three."""
  case = make('glossy black',color,rough=.22)
  rim = [(-1.51,-.84),(1.51,-.84),(1.51,-.25),(1.42,.04),(1.24,.28),(.75,.58),(.46,.94),
         (.31,1.55),(.16,1.91),(-.1,2.14),(-.5,2.26),(-1,2.23),(-1.29,2.07),(-1.46,1.75),(-1.51,1.36)]
  p = [plate(rim, .48, at=(0,0,1.53), bevel=.022, mat=case, name='Bent rim'),
       plate(rim, .035, at=(0,0,1.77), mat='brass', name='Lid binding'),
       plate(rim, .061, at=(0,0,1.823), mat=case, name='Lid'),
       box((3.02,.68,.126),(0,-1.159,1.36),mat=case,name='Key bed'),
       box((2.8,.03,.04),(0,-.857,1.523),mat='#961e30',name='Felt strip'),
       box((.38,.11,.72),(0,-.8,.94),mat=case,name='Pedal lyre')]
  for x,y in ((-1.3,-.86),(1.3,-.86),(-.68,1.78)):
    p.extend([cylinder(.069,1.19,(x,y,.72),r2=.122,sides=8,mat=case,name='Tapered leg'),
              cylinder(.09,.15,(x,y,.133),mat='brass',name='Ferrule'), _dial(x,y,.067,.067,.104,INK,'Caster')])
  for sign in (-1,1):
    p.append(box((.144,.66,.219),(sign*1.437,-1.165,1.483),mat=case,name='Cheek'))
  for x in (-.116,0,.116):
    p.append(box((.062,.28,.048),(x,-.92,.609),bevel=.019,mat='brass',name='Pedal'))
  white, w = 0, 2.72/52
  for note in range(21,109):
    black = note % 12 in (1,3,6,8,10)
    x = (white-26+(0 if black else .5))*w
    if black:
      p.append(box((w*.59,.34,.09),(x,-1.036,1.524),bevel=.004,mat=INK,name=f'Black key {note}'))
    else:
      p.append(box((w*.963,.574,.068),(x,-1.161,1.456),bevel=.002,mat=MILK,name=f'White key {note}'))
      white += 1
  return _whole('Grand piano',p,at,rot,on,size)


def submarine(size=1, color='#f6ad26', at=(0, 0, 0), rot=None, on=None):
  p = [sphere((1.87,.76,.78),(0,0,.78),mat=color,name='Pressure hull'),
       box((1,.64,.66),(-.16,0,1.58),bevel=.2,mat=color,name='Sail'),
       box((1.04,.675,.11),(-.16,0,1.89),bevel=.052,mat=TRIM,name='Conning rail'),
       tube([(-.27,0,1.9),(-.27,0,2.24),(-.35,0,2.34),(-.6,0,2.34)],.092,mat=STEEL,name='Periscope'),
       cylinder(.137,.136,(-.64,0,2.34),axis='x',mat=INK,name='Eyepiece'),
       plate([(1.14,.78),(1.81,1.45),(1.94,1.4),(1.78,.78),(1.94,.16),(1.81,.11)],.133,stand=True,mat=TRIM,name='Rudder'),
       cylinder(.105,.46,(1.91,0,.78),axis='x',mat=STEEL,name='Propeller shaft')]
  for i in range(3):
    a = i*math.tau/3
    p.append(sphere((.062,.119,.3),(2.077,-.223*math.sin(a),.78+.223*math.cos(a)),rot=(i*120,0,0),mat='brass',name='Propeller'))
  for side in (-1,1):
    for x in (-.85,0,.85):
      y = side*.76*math.sqrt(1-(x/1.87)**2)
      p += [_dial(x,y,.8,.266,.21,INK,'Porthole'),
            torus(.226,.039,(x,y+side*.106,.8),axis='y',mat=STEEL,name='Flange'),
            sphere((.2,.057,.2),(x,y+side*.095,.8),mat=make('glossy black','#276287'),name='Glass')]
  return _whole('Submarine',p,at,rot,on,size)


def espresso_machine(size=1, color='#c24032', at=(0, 0, 0), rot=None, on=None):
  p = [box((1.84,1.45,.24),(0,0,.12),bevel=.095,mat=color,name='Base'),
       box((1.62,.8,1.98),(0,.286,1.15),bevel=.15,mat=color,name='Boiler'),
       box((1.84,1.42,.62),(0,0,1.95),bevel=.136,mat=color,name='Fascia'),
       box((1.7,1.27,.067),(0,0,2.26),mat=STEEL,name='Cup warmer'),
       box((1.58,.65,.052),(0,-.34,.251),mat=STEEL,name='Drip tray'),
       cylinder(.312,.18,(-.14,-.397,1.61),mat=STEEL,name='Group head'),
       cylinder(.241,.104,(-.14,-.397,1.484),mat=INK,name='Portafilter'),
       capsule((-.17,-.397,1.49),(-.89,-.94,1.49),.062,.088,mat=OAK,name='Handle'),
       tube([(.609,-.38,1.67),(.648,-.52,1.34),(.88,-.651,.89),(.895,-.64,.69)],.042,mat=STEEL,name='Steam wand'),
       _dial(0,-.712,1.937,.245,.094,STEEL,'Gauge'),
       _dial(0,-.762,1.937,.205,.018,MILK,'Pressure scale'),
       capsule((0,-.779,1.918),(.103,-.779,2.046),.013,mat=INK,name='Needle'),
       lathe([(.133,0),(.188,.031),(.256,.343),(.25,.37),(.222,.366),(.157,.061),(.12,.045),(0,.045),(0,0)],
             at=(-.14,-.415,.28),mat=MILK,name='Cup'),
       torus(.11,.028,(.114,-.415,.489),axis='y',mat=MILK,name='Cup handle'),
       cylinder(.214,.012,(-.14,-.415,.592),mat='#703c1f',name='Espresso')]
  for i in range(-5,6):
    p.append(box((.057,.51,.011),(i*.133,-.34,.277),mat=INK,name='Drain slot'))
  for x in (-.568,.568):
    p += [_dial(x,-.725,1.94,.131,.112,INK,'Valve'),_dial(x,-.781,1.94,.088,.019,STEEL,'Valve cap')]
  return _whole('Espresso machine',p,at,rot,on,size)


def _roof(width, depth, z, pitch, mat):
  """Symmetric pitched roof, sharing its ridge and eave line."""
  run = width/2
  return [box((math.hypot(run,pitch)+.052,depth,.117),(s*run/2,0,z+pitch/2),
              rot=(0,s*math.degrees(math.atan2(pitch,run)),0),mat=mat,name='Roof') for s in (-1,1)]


def birdhouse(size=1, color='#ffcc74', at=(0, 0, 0), rot=None, on=None):
  face = [(-.67,.111),(.67,.111),(.67,1.35),(0,1.945),(-.67,1.35)]
  hole = [(.23*math.cos(i*math.tau/48),1.146+.23*math.sin(i*math.tau/48)) for i in range(48)]
  p = _roof(1.79,1.566,1.205,.797,'#3a6972')
  p += [box((1.62,1.43,.14),(0,0,.07),mat=OAK,name='Base'),
        plate(face,.116,holes=[hole],stand=True,at=(0,-.54,0),mat=color,name='Entrance'),
        plate(face,.116,stand=True,at=(0,.54,0),mat=OAK,name='Back'),
        torus(.252,.035,(0,-.603,1.146),axis='y',mat=OAK,name='Entrance trim'),
        _dial(0,-.733,.693,.061,.46,OAK,'Perch')]
  for s in (-1,1):
    p += [box((.11,1,1.249),(s*.609,0,.737),mat=color,name='Side'),
          _dial(s*.535,-.602,.285,.033,.028,'brass','Fastener')]
  return _whole('Birdhouse',p,at,rot,on,size)


def wishing_well(size=1, color='#ad4633', at=(0, 0, 0), rot=None, on=None):
  p = _roof(2.97,2.27,2.55,.82,color)
  for row in range(4):
    for i in range(12):
      mid = (i+.5*(row%2))*math.tau/12
      outline = [(r*math.cos(mid+k*.126),r*math.sin(mid+k*.126)) for r,side in ((1.16,1),(.874,-1)) for k in range(-2*side,3*side,side)]
      p.append(plate(outline,.236,at=(0,0,.12+.25*row),bevel=.013,mat=['#a58c75','#bca68b','#dac9ad'][(row+i*2)%3],name='Masonry'))
  p += [cylinder(.9,.048,(0,0,.6),mat='#235566',name='Water'),
        cylinder(.086,2.86,(0,0,2),axis='x',mat=OAK,name='Winch'),
        capsule((1.434,0,2),(1.434,0,1.68),.046,mat=STEEL,name='Crank'),
        capsule((1.434,0,1.68),(1.69,0,1.68),.057,mat=OAK,name='Handle'),
        capsule((0,0,2),(0,0,1.455),.024,mat='#cd9e63',name='Rope'),
        tube([(-.197,0,1.243),(0,0,1.47),(.197,0,1.243)],.021,mat=STEEL,name='Bail'),
        lathe([(.147,0),(.205,.33),(.182,.33),(.131,.018),(0,.018),(0,0)],at=(0,0,.925),mat=OAK,name='Bucket')]
  for i in range(-4,5):
    p.append(torus(.091,.022,(i*.044,0,2),axis='x',mat='#cd9e63',name='Rope coil'))
  for s in (-1,1):
    p.append(box((.171,.227,1.744),(s*1.026,0,1.845),mat=OAK,name='Upright'))
  return _whole('Wishing well',p,at,rot,on,size)


def lighthouse(size=1, color='#bf4031', at=(0, 0, 0), rot=None, on=None):
  p = [cylinder(.9,.196,(0,0,.098),mat=INK,name='Foundation'),
       box((.315,.153,.667),(0,-.721,.52),mat=OAK,name='Door')]
  for i in range(5):
    p.append(cylinder(.766-.062*i,.6,(0,0,.49+.6*i),r2=.766-.062*(i+1),mat=color if i%2 else MILK,name='Tower'))
    if i > 0:
      p.append(_dial(0,-.73+.062*i,.49+.6*i,.099,.086,INK,'Window'))
  for r,z,h,c in ((.742,3.25,.15,INK),(.451,3.39,.18,color),(.369,3.797,.65,make('lamp','#ffcf75',glow=2)),(.535,4.12,.086,INK)):
    p.append(cylinder(r,h,(0,0,z),mat=c,name='Lantern gallery'))
  p += [torus(.68,.024,(0,0,3.65),mat=INK,name='Rail'),
        cylinder(.536,.39,(0,0,4.34),r2=.051,mat=color,name='Lantern roof'),
        sphere(.085,(0,0,4.56),mat='brass',name='Finial')]
  for i in range(12):
    a=i*math.tau/12
    for r,z,h in ((.68,3.473,.36),(.369,3.79,.66)):
      p.append(cylinder(.021,h,(r*math.cos(a),r*math.sin(a),z),sides=10,mat=INK,name='Post'))
  return _whole('Lighthouse',p,at,rot,on,size)
