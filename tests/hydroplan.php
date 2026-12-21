<?php
declare(strict_types=1);
namespace Jlm\HydroPlan;
require_once __DIR__.'/../server/espace-prive.php';

$dir=sys_get_temp_dir().'/hp-'.nowId();
must(mkdir($dir,0700));
try {
    $email='test@example.org';
    $id=digest($email);
    must(enrollmentState(OWNER,null)==='active');
    must(enrollmentState(OWNER,['state'=>'pending'])==='active');
    must(enrollmentState(OWNER,['state'=>'suspended'])==='suspended');
    must(enrollmentState($id,null)==='pending');
    must(enrollmentState($id,['state'=>'pending'])==='pending');
    must(enrollmentState($id,['state'=>'active'])==='active');
    must(enrollmentState($id,['state'=>'suspended'])==='suspended');
    $links=[];
    $send=static function($to,$link) use (&$links,$email){
        must($to===$email && str_starts_with($link,ORIGIN.ENTRY.'?p=activation#'));
        $links[]=explode('#',$link)[1];
        return true;
    };
    issue($dir,$email,$send);
    $pass=nowId();
    must(enroll($dir,$links[0],'court')==='weak');
    must(enroll($dir,$links[0],$pass,$confirmed)==='pending');
    must($confirmed===$email);
    must(enroll($dir,$links[0],$pass,$confirmed)==='expired');
    must($confirmed===null);
    must(!str_contains(file_get_contents($dir.'/accounts.json'),$pass));
    must(authenticate($dir,$email,'wrong')===null);
    $u=authenticate($dir,$email,$pass);
    must($u['state']==='pending');
    $session=['id'=>$id,'revision'=>$u['revision'],'birth'=>time(),'last'=>time()];
    $who=static fn($s)=>db($dir,static fn($d)=>current($d,$s));
    must($who($session)===null);
    must(!moderate($dir,$session,$id,'approve',$u['revision']));
    $admin=['id'=>OWNER,'revision'=>nowId(),'birth'=>time(),'last'=>time()];
    db($dir,static function(&$d) use ($admin){
        $d['users'][OWNER]=['state'=>'active','revision'=>$admin['revision'],'since'=>time()];
    });
    must(!moderate($dir,$admin,OWNER,'suspend',$admin['revision']));
    must(moderate($dir,$admin,$id,'approve',$u['revision']));
    $session['revision']=authenticate($dir,$email,$pass)['revision'];
    must($who($session)===$id);
    must(!$who(['last'=>time()-1801]+$session));
    must(!$who(['birth'=>time()-28801]+$session));
    must(!moderate($dir,$session,$id,'suspend',$session['revision']));
    issue($dir,$email,$send);
    must(moderate($dir,$admin,$id,'suspend',$session['revision']));
    must(!$who($session) && enroll($dir,$links[1],$pass)==='expired');
    issue($dir,$email,$send);
    must(count($links)===2);
    must(moderate($dir,$admin,$id,'resume',authenticate($dir,$email,$pass)['revision']));
    must(!$who($session));
    $session['revision']=authenticate($dir,$email,$pass)['revision'];
    issue($dir,$email,$send);
    must(enroll($dir,$links[2],nowId())==='active');
    must(!$who($session) && !authenticate($dir,$email,$pass));
    for($i=0;$i<4;$i++) must(quota($dir,'mail',$id,'127.0.0.1','fixture')===($i<3));
    must(software($dir)===null);
    atomic($dir.'/hydroplan.data','unknown');
    try { software($dir); throw new \LogicException('Unpinned upload accepted'); }
    catch (\RuntimeException $e) {}
    unlink($dir.'/hydroplan.data');
    atomic($dir.'/hydroplan-'.UPDATE.'.data','unknown');
    try { software($dir); throw new \LogicException('Unpinned upgrade accepted'); }
    catch (\RuntimeException $e) {}
    echo "OK HydroPlan — comptes de test, aucune émission de courrier.\n";
} finally {
    foreach(glob($dir.'/*') as $f) unlink($f);
    rmdir($dir);
}
