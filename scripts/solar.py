"""Educational solar latitude envelopes. No longitude or country inference.
NOAA equation source: https://gml.noaa.gov/grad/solcalc/solareqns.PDF
Angles in degrees. Positive latitude/declination means north.
"""
import math,datetime,calendar
OBLIQUITY=23.44

def declination(date_iso):
    d=datetime.date.fromisoformat(date_iso)
    days=366 if calendar.isleap(d.year) else 365
    gamma=2*math.pi*(d.timetuple().tm_yday-1)/days
    return math.degrees(0.006918-0.399912*math.cos(gamma)+0.070257*math.sin(gamma)-0.006758*math.cos(2*gamma)+0.000907*math.sin(2*gamma)-0.002697*math.cos(3*gamma)+0.00148*math.sin(3*gamma))

def merge(intervals):
    xs=sorted((max(-90,a),min(90,b)) for a,b in intervals if b>=-90 and a<=90)
    out=[]
    for a,b in xs:
        if a>b:continue
        if out and a<=out[-1][1]+1e-9:out[-1][1]=max(out[-1][1],b)
        else:out.append([a,b])
    return out

def bands(elevation,error=5,date_iso=None,solar_noon=False,direction='unknown',declination_interval=None):
    if not all(math.isfinite(v) for v in [elevation,error]):raise ValueError('Finite angles required')
    if not 0<=elevation<=90 or not 0<=error<=30:raise ValueError('Elevation 0..90; error 0..30')
    if direction not in {'north','south','unknown'}:raise ValueError('Unknown direction')
    hlo=max(0,elevation-error);hhi=min(90,elevation+error)
    if declination_interval is not None:
        dmin,dmax=declination_interval
        if not(-OBLIQUITY<=dmin<=dmax<=OBLIQUITY):raise ValueError('Declination interval outside physical model')
    elif date_iso:
        delta=declination(date_iso)
        dmin=max(-OBLIQUITY,delta-0.5);dmax=min(OBLIQUITY,delta+0.5)
    else:dmin,dmax=-OBLIQUITY,OBLIQUITY
    zlo,zhi=90-hhi,90-hlo
    ignored_direction=not solar_noon or elevation>=85
    direction_used='unknown' if ignored_direction else direction
    if not solar_noon:
        intervals=merge([[dmin-zhi,dmax+zhi]])
        method='necessary_envelope_any_hour'
    else:
        intervals=[]
        if direction_used in {'south','unknown'}:intervals.append([dmin+zlo,dmax+zhi])
        if direction_used in {'north','unknown'}:intervals.append([dmin-zhi,dmax-zlo])
        intervals=merge(intervals);method='conditional_solar_noon_envelope'
    return {'latitude_intervals':intervals,'declination_interval':[dmin,dmax],'elevation_interval':[hlo,hhi],'method':method,'direction_used':direction_used,'longitude_inferred':False,'probability':None,'country_elimination':False,'warnings':['Only a necessary latitude envelope, not a location estimate.','Solar noon must be externally established, not assumed from civil clock time.','Map geometry is not Street View coverage; do not eliminate countries.']}

def elevation(latitude,declination_deg,hour_angle):
    p,d,t=map(math.radians,[latitude,declination_deg,hour_angle])
    return math.degrees(math.asin(max(-1,min(1,math.sin(p)*math.sin(d)+math.cos(p)*math.cos(d)*math.cos(t)))))

def shadow_elevation(height,length):
    if not(math.isfinite(height) and math.isfinite(length)) or height<=0 or length<0:raise ValueError('Positive height and nonnegative horizontal shadow length required')
    return math.degrees(math.atan2(height,length))

if __name__=='__main__':
    import argparse,json
    p=argparse.ArgumentParser();p.add_argument('elevation',type=float);p.add_argument('--error',type=float,default=5);p.add_argument('--date');p.add_argument('--noon',action='store_true');p.add_argument('--direction',choices=['north','south','unknown'],default='unknown');a=p.parse_args()
    print(json.dumps(bands(a.elevation,a.error,a.date,a.noon,a.direction),indent=2))
