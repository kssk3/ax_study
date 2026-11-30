pending = {}

def tracer(frame, event, arg):
    fid = id(frame)
    if fid in pending:
        steps.append(pending.pop(fid))
    if event == "line":
        pending[fid] = frame.f_lineno
