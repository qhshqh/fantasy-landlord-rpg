# Turns every wav of a folder into an mp3 beside it with the encoder that Windows brings along.
param([string]$Folder)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]
$methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$forResult = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$forProgress = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1' } | Select-Object -First 1
function Wait-Result($Op, [Type]$Type) { $t = $forResult.MakeGenericMethod($Type).Invoke($null, @($Op)); $t.Wait(); $t.Result }
$dir = Wait-Result ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($Folder)) ([Windows.Storage.StorageFolder])
foreach ($wav in Get-ChildItem $Folder -Filter *.wav) {
  $in = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($wav.FullName)) ([Windows.Storage.StorageFile])
  $out = Wait-Result ($dir.CreateFileAsync($wav.BaseName + '.mp3', [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
  $music = $wav.BaseName.StartsWith('bgm-')
  $profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp3([Windows.Media.MediaProperties.AudioEncodingQuality]::High)
  $profile.Audio.Bitrate = if ($music) { 160000 } else { 128000 }
  $profile.Audio.ChannelCount = 2
  $profile.Audio.SampleRate = 44100
  $job = Wait-Result ((New-Object Windows.Media.Transcoding.MediaTranscoder).PrepareFileTranscodeAsync($in, $out, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
  if (-not $job.CanTranscode) { throw "$($wav.Name): $($job.FailureReason)" }
  $forProgress.MakeGenericMethod([double]).Invoke($null, @($job.TranscodeAsync())).Wait()
}
