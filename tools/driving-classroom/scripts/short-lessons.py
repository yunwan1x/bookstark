"""Assemble the reviewed Mandarin coach and a quiet continuous room bed."""
import sys
from narrate import mix,read,clip,sec

def posts():
    a,b,c=map(read,['postsVoice','postsDiction','bayClearance'])
    # Keep the initial safety check. The second take's turn had a
    # sibilant in place of 左. Use 左 from the same coach's 左前角.
    x=b.copy()
    x[sec(10.705):sec(11.015)]=0
    p=clip(c,3.307,3.556)
    x[sec(10.719):sec(10.719)+len(p)]=p*.76
    lines=[
      [.35,3.53,'车身偏右，先看两边的柱子。'],
      [3.84,5.42,'确认四周安全。'],
      [5.74,7.31,'看右边的后视镜。'],
      [9.09,12.45,'慢慢倒车，往左转动方向盘。'],
      [12.67,15.77,'再向右转，车身摆直后回正。'],
      [16.78,19.08,'车尾过了，还有哪里没过？'],
      [19.24,22.5,'看这里，后视镜比车身更宽。'],
      [22.6,25.4,'留意车后，看不清就停车。'],
      [25.78,29.5,'停稳以后，再看看两边还剩多少空间。']]
    mix('posts',30,lines,[(.16,a,.16,5.59),(5.55,b,5.55,7.25),(8.96,x,8.96,12.57),(12.57,b,12.57,15.88),
      (16.60,b,15.88,17.11),(17.67,b,17.2,18.76),(19.02,b,18.76,22.50),(22.50,b,22.50,29.86)])

if __name__=='__main__':
    for key in sys.argv[1:] or ['posts']:
        {'posts':posts}[key]()
