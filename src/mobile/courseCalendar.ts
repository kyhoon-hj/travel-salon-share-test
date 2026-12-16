import type {SavedCourse} from './savedCourses';

type CalendarCourse = Pick<SavedCourse,'id'|'title'|'day'>;

function foldCalendarLine(line:string) {
  const encoder=new TextEncoder();
  let folded='';
  let width=0;
  for(const character of line) {
    const size=encoder.encode(character).length;
    if(width+size>75) {
      folded+='\r\n ';
      width=1;
    }
    folded+=character;
    width+=size;
  }
  return folded;
}

export function courseCalendarText(course:CalendarCourse,now=new Date()) {
  const title=course.title.replace(/\\/g,'\\\\').replace(/\r\n|[\r\n]/g,'\\n')
    .replace(/[,;]/g,character=>`\\${character}`);
  const timestamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Travel Salon//Saved Trip//EN',
    'BEGIN:VEVENT',
    `UID:${course.id}@travel-salon`,
    `DTSTAMP:${timestamp}`,
    `DTSTART;VALUE=DATE:${course.day.replaceAll('-','')}`,
    foldCalendarLine(`SUMMARY:${title}`),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadCourseCalendar(course:CalendarCourse) {
  const file=new Blob([courseCalendarText(course)],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;
  link.download='travel-salon.ics';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
