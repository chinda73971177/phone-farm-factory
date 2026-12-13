# Enable nested KVM inside Hyper-V VM kvm-phone-farm.
# The guest must be powered off for ExposeVirtualizationExtensions to apply.
$ErrorActionPreference = 'Stop'
$VmName = 'kvm-phone-farm'

$vm = Get-VM -Name $VmName
Write-Host "VM $VmName state=$($vm.State)"
$cpu = Get-VMProcessor -VMName $VmName
Write-Host "ExposeVirtualizationExtensions=$($cpu.ExposeVirtualizationExtensions)"

if ($vm.State -ne 'Off') {
    Write-Host "Shutting down $VmName..."
    Stop-VM -Name $VmName -Force
    $deadline = (Get-Date).AddMinutes(3)
    do {
        Start-Sleep -Seconds 2
        $vm = Get-VM -Name $VmName
    } while ($vm.State -ne 'Off' -and (Get-Date) -lt $deadline)
    if ($vm.State -ne 'Off') {
        throw "VM did not power off in time (state=$($vm.State))"
    }
}

Set-VMProcessor -VMName $VmName -ExposeVirtualizationExtensions $true
$cpu = Get-VMProcessor -VMName $VmName
if (-not $cpu.ExposeVirtualizationExtensions) {
    throw 'Failed to enable ExposeVirtualizationExtensions'
}

Start-VM -Name $VmName
Write-Host "Started $VmName with nested virtualization enabled."
